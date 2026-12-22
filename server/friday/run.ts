import { getStore } from '@netlify/blobs';
import { serverConfig } from '../config';
import { downloadSource, footballDataTtl, FreeFootballProvider } from '../providers/free-football';
import { Repository } from '../repositories/supabase';
import { FootballService } from '../service';
import {
  closing,
  last20,
  leagues,
  parseMatches,
  replay,
  sides,
  version,
  type Match,
} from './model';
import { weekendEvents, type Event } from './unibet';

export type Mode = 'goals' | 'prices' | 'settle';
const local = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Brussels' });
const shift = (day: string, n: number) =>
  new Date(Date.parse(day) + n * 86400000).toISOString().slice(0, 10);

/** UTC slots: goals Friday 11:00, prices Friday 18:10/20:10 or Saturday 08:10, results Tuesday. */
export function slotAt(now: number): { friday: string; mode: Mode } | null {
  const d = new Date(now);
  const day = d.toISOString().slice(0, 10);
  const hour = d.getUTCHours();
  if (d.getUTCDay() === 5 && hour >= 11 && hour < 14) return { friday: day, mode: 'goals' };
  if (d.getUTCDay() === 5 && hour >= 18) return { friday: day, mode: 'prices' };
  if (d.getUTCDay() === 6 && hour >= 8 && hour < 11)
    return { friday: shift(day, -1), mode: 'prices' };
  if (d.getUTCDay() === 2 && hour >= 15 && hour < 18)
    return { friday: shift(day, -4), mode: 'settle' };
  return null;
}
/** Friday through Monday in Belgium. */
export const inWeekend = (kickoff: string, friday: string) => {
  const day = local.format(Date.parse(kickoff));
  return day >= friday && day <= shift(friday, 3);
};

type Base = Pick<Event, 'id' | 'league' | 'home' | 'away' | 'names' | 'kickoff' | 'date'>;
export type GoalsRow = Base & {
  over: number;
  under: number;
  /** Bookmaker chance without margin. */
  market: number;
  p: number | null;
  pick: boolean;
};
export type PriceRow = Base & {
  side: string;
  odd: number;
  /** Early market chance and predicted closing chance. */
  market: number;
  p: number;
};
type Meta = {
  version: string;
  friday: string;
  recordedAt: string;
  unmapped: string[];
  failed: string[];
};
export type GoalsRecord = Meta & { rows: GoalsRow[] };
export type PriceRecord = Meta & { rows: PriceRow[]; picks: number[] };
export type Outcome = { goals: [number, number]; closing: Record<string, number> };
export type Results = { checkedAt: string; complete: boolean; matches: Record<string, Outcome> };

const base = ({ id, league, home, away, names, kickoff, date }: Event): Base => ({
  id,
  league,
  home,
  away,
  names,
  kickoff,
  date,
});
const upcoming = (events: Event[], friday: string, now: number) =>
  events.filter((e) => Date.parse(e.kickoff) > now && inWeekend(e.kickoff, friday));

export function goalsRows(
  events: Event[],
  season: Match[],
  friday: string,
  now: number,
): GoalsRow[] {
  const states = new Map(leagues.map((l) => [l, replay(l, season, friday)]));
  return upcoming(events, friday, now).flatMap((e) => {
    const over = e.prices['>1.5'],
      under = e.prices['<1.5'];
    if (!over || !under) return [];
    const p = last20(states.get(e.league)!, e);
    return [
      {
        ...base(e),
        over,
        under,
        market: 1 / over / (1 / over + 1 / under),
        p,
        // Fixed before the trial: price 1.15–1.40 and at least 3% expected value.
        pick: p !== null && over >= 1.15 && over <= 1.4 && p * over - 1 >= 0.03,
      },
    ];
  });
}

export function priceRows(
  events: Event[],
  season: Match[],
  early: Match[],
  friday: string,
  now: number,
): Pick<PriceRecord, 'rows' | 'picks'> {
  const states = new Map(leagues.map((l) => [l, replay(l, season, friday)]));
  const rows = upcoming(events, friday, now).flatMap((e) => {
    const found = early.filter(
      (m) => m.league === e.league && m.home === e.home && m.away === e.away && m.date === e.date,
    );
    if (found.length !== 1) return [];
    const model = closing(states.get(e.league)!, found[0]);
    return sides.flatMap((side) => {
      const odd = e.prices[side],
        m = model[side];
      return odd && m ? [{ ...base(e), side, odd, market: m.market, p: m.p }] : [];
    });
  });
  const value = (i: number) => rows[i].p * rows[i].odd - 1;
  const matches = new Set<string>();
  // Fixed before the trial: odds 2–3, positive value, one outcome per match, three per weekend.
  const picks = rows
    .map((_, i) => i)
    .filter((i) => rows[i].odd >= 2 && rows[i].odd <= 3 && value(i) > 0)
    .sort((a, b) => value(b) - value(a))
    .filter((i) => !matches.has(rows[i].id) && matches.add(rows[i].id))
    .slice(0, 3);
  return { rows, picks };
}

/** Final score and closing chances from the season file; a moved match stays open. */
export function outcomes(rows: Base[], season: Match[]): Record<string, Outcome> {
  const out: Record<string, Outcome> = {};
  for (const row of rows) {
    const found = season.filter(
      (m) =>
        m.goals &&
        m.league === row.league &&
        m.home === row.home &&
        m.away === row.away &&
        m.date === row.date,
    );
    if (found.length !== 1) continue;
    const p = found[0].prices;
    const chances: Record<string, number> = {};
    for (const group of [
      ['H', 'D', 'A'],
      ['>2.5', '<2.5'],
    ]) {
      const total = group.reduce((s, o) => s + 1 / (p['AvgC' + o] ?? NaN), 0);
      if (Number.isFinite(total)) for (const o of group) chances[o] = 1 / p['AvgC' + o] / total;
    }
    out[row.id] = { goals: found[0].goals!, closing: chances };
  }
  return out;
}

export const storeName = (context: string) =>
  context === 'production' ? 'matchday-friday-v1' : 'matchday-friday-test';

export async function runFriday({ friday, mode }: { friday: string; mode: Mode }, context: string) {
  const store = getStore({ name: storeName(context), consistency: 'strong' });
  const config = serverConfig();
  const repo = new Repository(config.supabaseUrl, config.supabaseKey);
  const service = new FootballService(new FreeFootballProvider(config.season), repo);
  // Same cache key and refresh moments as the app: at most two downloads per file per week.
  const source = async (url: string) =>
    parseMatches(
      (
        await service.cached('free-football:source:v1:' + url, footballDataTtl(), () =>
          downloadSource(url),
        )
      ).text,
    );
  const year = String(config.season).slice(-2) + String(config.season + 1).slice(-2);
  const season: Match[] = [];
  for (const league of leagues)
    season.push(...(await source(`https://www.football-data.co.uk/mmz4281/${year}/${league}.csv`)));

  const key = `${friday}/${mode}`;
  if (mode !== 'settle' && !(await store.get(key, { type: 'json' }))) {
    const early =
      mode === 'prices' ? await source('https://www.football-data.co.uk/fixtures.csv') : [];
    const now = Date.now();
    const { events, unmapped, failed } = await weekendEvents(now, Date.parse(shift(friday, 5)));
    const meta = {
      version,
      friday,
      recordedAt: new Date().toISOString(),
      unmapped,
      failed,
    };
    const content =
      mode === 'goals'
        ? { rows: goalsRows(events, season, friday, Date.now()) }
        : priceRows(events, season, early, friday, Date.now());
    // Without rows the next slot may try again; nothing is filled in afterwards.
    if (content.rows.length) await store.setJSON(key, { ...meta, ...content }, { onlyIfNew: true });
    console.log('Friday trial', key, events.length, content.rows.length);
  }

  // Settle this and the previous weekends until every match has a result (at most five weeks).
  for (let week = 0; week < 5; week++) {
    const day = shift(friday, -7 * week);
    const old = (await store.get(`${day}/results`, { type: 'json' })) as Results | null;
    if (old?.complete) continue;
    const records = (await Promise.all(
      ['goals', 'prices'].map((m) => store.get(`${day}/${m}`, { type: 'json' })),
    )) as ({ rows: Base[] } | null)[];
    const rows = records.flatMap((r) => r?.rows ?? []);
    if (!rows.length) continue;
    const matches = { ...old?.matches, ...outcomes(rows, season) };
    if (!Object.keys(matches).length) continue;
    await store.setJSON(`${day}/results`, {
      checkedAt: new Date().toISOString(),
      complete:
        records.every(Boolean) &&
        rows.every((r) => matches[r.id]) &&
        Date.parse(day) < Date.now() - 4 * 86400000,
      matches,
    } satisfies Results);
  }
}
