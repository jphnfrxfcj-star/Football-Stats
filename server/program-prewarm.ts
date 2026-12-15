import { orgSeasonReader } from './providers/football-data-org';
import { isUpcoming } from '../src/analysis/recap';
import { prepareListOdds, unibetOdds } from './providers/unibet';
import { serverConfig } from './config';
import { Repository } from './repositories/supabase';
import { MultiLeagueProvider } from './providers/multi-league';
import { ResilientFootballProvider } from './providers/resilient-football';
import { downloadSource } from './providers/free-football';
import { FootballService } from './service';

export function programDate(now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Brussels',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

export function programPrewarmEnabled(env = process.env) {
  return (
    env.DEMO_MODE === 'false' &&
    env.PROGRAM_PREWARM_ENABLED !== 'false' &&
    (!env.FOOTBALL_PROVIDER || env.FOOTBALL_PROVIDER.trim() === 'free-football')
  );
}

export async function runProgramPrewarm() {
  if (!programPrewarmEnabled()) return { skipped: true };
  const config = serverConfig();
  const repo = new Repository(config.supabaseUrl, config.supabaseKey, true);
  let service: FootballService;
  const read = (url: string, ttl: number) =>
    service.cached(`free-football:source:v1:${url}`, ttl, () => downloadSource(url));
  const org = orgSeasonReader(
    config.season,
    process.env.FOOTBALL_DATA_ORG_KEY?.trim(),
    (key, ttl, load) => service.cached(key, ttl, load),
    () => repo.rateLimit('provider:football-data-org', 9, 60),
  );
  const primary = new MultiLeagueProvider(config.season, read, org);
  const provider = new ResilientFootballProvider(
    config.season,
    primary,
    repo,
    read,
    (key, ttl, loader) => service.cached(key, ttl, loader),
    process.env.FOOTBALL_DATA_ORG_KEY?.trim(),
  );
  service = new FootballService(provider, repo);
  const date = programDate();
  const program = await service.prepareProgram(date);
  if (program.skipped) return { date, ...program };
  const [odds, previews] = program.fixtures
    ? await Promise.all([
        process.env.ODDS_PREWARM_ENABLED === 'false' ? undefined : prepareDayOdds(service, date),
        process.env.PREVIEW_PREWARM_ENABLED === 'false'
          ? undefined
          : prepareDayPreviews(service, date),
      ])
    : [];
  const week = await prepareWeek(service, primary, date);
  return { date, ...program, odds, previews, week };
}

// Advance the Brussels calendar label, independently of 23/25-hour local days.
export function futureProgramDates(date: string) {
  return Array.from({ length: 7 }, (_, i) =>
    new Date(Date.parse(date) + (i + 1) * 86400000).toISOString().slice(0, 10),
  );
}

export async function prepareWeek(
  service: FootballService,
  primary: Pick<MultiLeagueProvider, 'fixtures'>,
  date: string,
) {
  if (process.env.WEEK_PREWARM_ENABLED === 'false') return { skipped: true };
  try {
    const dates = futureProgramDates(date);
    const fixtures = await service.prepareFuturePrograms(dates, (days) => primary.fixtures(days));
    if (!fixtures) return { skipped: true };
    const [odds, previews] = await Promise.all([
      process.env.ODDS_PREWARM_ENABLED === 'false'
        ? undefined
        : prepareListOdds(
            service,
            fixtures,
            process.env.WEEK_DETAIL_ODDS_ENABLED !== 'false',
          ).catch(() => {
            console.warn('Week odds preparation unavailable');
            return { unavailable: true };
          }),
      process.env.PREVIEW_PREWARM_ENABLED === 'false'
        ? undefined
        : service.prepareWeekPreviews(dates, fixtures).catch(() => {
            console.warn('Week preview preparation unavailable');
            return { unavailable: true };
          }),
    ]);
    return { days: dates.length, fixtures: fixtures.length, odds, previews };
  } catch {
    console.warn('Week preparation unavailable');
    return { unavailable: true };
  }
}

export async function prepareDayPreviews(service: FootballService, date: string) {
  try {
    const upcoming = (await service.fixtures(date)).filter((f) => isUpcoming(f));
    return await service.preparePreviews(date, upcoming);
  } catch {
    console.warn('Day preview preparation unavailable');
    return { unavailable: true };
  }
}

// Reuse the program just saved and its existing five-minute event cache.
// Never spend comparison-provider credits or fail the program on an odds outage.
export async function prepareDayOdds(service: FootballService, date: string) {
  try {
    const fixtures = (await service.fixtures(date)).filter((f) => isUpcoming(f));
    if (!fixtures.length) return { skipped: true };
    const report = await unibetOdds(service, fixtures);
    return { fixtures: fixtures.length, quotes: report.quotes.length };
  } catch {
    console.warn('Day odds preparation unavailable');
    return { unavailable: true };
  }
}
