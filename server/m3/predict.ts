import { createHash } from 'node:crypto';
// @ts-expect-error The same plain JavaScript implementation runs in the historical replay.
import { predictStrength } from '../../scripts/m3/strength.mjs';
import { weightedMarket } from '../../src/analysis/engine';
import type { Fixture } from '../../src/domain/models';
import { M3_VERSION } from './version';

// Full precision from scripts/m3/report.mjs, trained through 2022/23.
// The public docs/m3/results.json rounds these parameters to seven decimals.
const intercept = 1.2265852608933685;
const terms = [
  ['league', 0.7643697058197874, 0.029622095302567583, 0.07762932944000601],
  ['weighted', 0.7499392014336185, 0.07981609332810412, 0.01430638174642967],
  ['adjusted', 0.7555217534558096, 0.06987515722621669, 0.2445763179520223],
] as const;

const season = (f: Fixture) => Number(/^free-fixture-(\d{4})-/.exec(f.id)?.[1]);
const day = (f: Fixture) => f.sourceDate ?? f.kickoff.slice(0, 10);
const includes = (f: Fixture, id: string) => f.home.id === id || f.away.id === id;
const validScore = (n: number | null) => n !== null && Number.isInteger(n) && n >= 0;

export function earlierFixtures(history: readonly Fixture[], target: Fixture, cutoff: number) {
  const year = season(target);
  // Restrict both methods to the same rolling five-season sample, even as the
  // shared Model 2.0 archive grows. Use calendar days for the replay's H2H weights.
  return history
    .filter(
      (f) =>
        f.league.id === target.league.id &&
        f.id !== target.id &&
        season(f) >= year - 4 &&
        season(f) <= year &&
        f.status === 'finished' &&
        Date.parse(f.kickoff) < cutoff &&
        day(f) < day(target),
    )
    .sort((a, b) => day(b).localeCompare(day(a)) || b.id.localeCompare(a.id));
}

/** Paired pre-match forecasts for Over 1.5. The scheduler owns the registration window. */
export function predictM3(
  history: readonly Fixture[],
  target: Fixture,
  registeredAt: string,
): Record<string, number | string | null> {
  const base = { m3_version: M3_VERSION, m3_registered_at: registeredAt };
  const abstain = (reason: string) => ({
    ...base,
    m3_reason: reason,
    m3_weighted: null,
    m3_blend: null,
  });
  const cutoff = Date.parse(registeredAt);
  const year = season(target);
  const forecast = { date: day(target), home: target.home.id, away: target.away.id };
  if (
    !Number.isFinite(year) ||
    !(cutoff < Date.parse(target.kickoff)) ||
    target.status !== 'scheduled' ||
    target.kickoffKnown === false ||
    forecast.home === forecast.away
  )
    return abstain('invalid-target');
  if (target.availability) return abstain('degraded-source');

  const earlier = earlierFixtures(history, target, cutoff);
  if (earlier.some((f) => f.availability)) return abstain('degraded-source');
  if (earlier.some((f) => !validScore(f.homeGoals) || !validScore(f.awayGoals)))
    return abstain('missing-score');
  if (new Set(earlier.map((f) => f.id)).size !== earlier.length)
    return abstain('duplicate-history');
  const recent = (id: string) => earlier.filter((f) => includes(f, id)).slice(0, 20);
  const homeHistory = recent(forecast.home),
    awayHistory = recent(forecast.away);
  if (Math.min(homeHistory.length, awayHistory.length) < 20) return abstain('short-history');
  const h2h = earlier
    .filter((f) => includes(f, forecast.home) && includes(f, forecast.away))
    .slice(0, 10);
  const daily = (f: Fixture) => ({ ...f, kickoff: day(f) });
  const current = weightedMarket(
    {
      fixture: daily(target),
      homeHistory: homeHistory.map(daily),
      awayHistory: awayHistory.map(daily),
      h2h: h2h.map(daily),
      source: 'live',
      updatedAt: registeredAt,
      warnings: [],
    },
    'over15',
  ).probability;
  if (current === null) return abstain('missing-model');
  const matches = earlier.map((f) => ({
    date: day(f),
    home: f.home.id,
    away: f.away.id,
    homeGoals: f.homeGoals!,
    awayGoals: f.awayGoals!,
  }));
  const row = {
    league:
      (matches.filter((m) => m.homeGoals + m.awayGoals >= 2).length + 1) / (matches.length + 2),
    weighted: current / 100,
    adjusted: predictStrength(matches, forecast).probability as number,
  };
  if (!Object.values(row).every(Number.isFinite)) return abstain('missing-model');
  const z = terms.reduce(
    (sum, [key, mean, sd, coefficient]) => sum + (coefficient * (row[key] - mean)) / sd,
    intercept,
  );
  return {
    ...base,
    m3_reason: null,
    m3_weighted: row.weighted,
    m3_blend: 1 / (1 + Math.exp(-z)),
    m3_league: row.league,
    m3_adjusted: row.adjusted,
    m3_history_count: matches.length,
    m3_history_until: matches[0].date,
    m3_input_hash: createHash('sha256').update(JSON.stringify({ forecast, matches })).digest('hex'),
  };
}
