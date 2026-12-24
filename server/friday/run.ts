import { getStore } from '@netlify/blobs';
import { ownLeagues } from '../../src/domain/fridayReport';
import { serverConfig } from '../config';
import { downloadSource, footballDataTtl, FreeFootballProvider } from '../providers/free-football';
import { Repository } from '../repositories/supabase';
import { FootballService } from '../service';
import { clubLabel } from './clubs';
import {
  closing,
  last20,
  leagues,
  parseMatches,
  replay,
  sides,
  version,
  type Match,
  type Prediction,
} from './model';
import { closing2, fair, replayMarket, version2 } from './model2';
import { weekendEvents, type Event } from './unibet';

export type Mode = 'goals' | 'prices' | 'settle';
const local = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Brussels' });
const shift = (day: string, n: number) =>
  new Date(Date.parse(day) + n * 86400000).toISOString().slice(0, 10);

/** UTC windows: goals Friday 11–14, prices Friday from 18 or Saturday 8–11, results Tuesday 15. */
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
        // Fixed before the trial: own competitions, price 1.15–1.40, at least 3% expected value.
        pick:
          p !== null &&
          ownLeagues.includes(e.league) &&
          over >= 1.15 &&
          over <= 1.4 &&
          p * over - 1 >= 0.03,
      },
    ];
  });
}

const ukClock = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Europe/London',
  dateStyle: 'short',
  timeStyle: 'short',
});
/** UK wall time to UTC, in winter and summer. */
export function kickoffOf(m: Pick<Match, 'date' | 'time'>) {
  if (!m.time) return null;
  const wall = Date.parse(`${m.date}T${m.time}:00Z`);
  const shown = Date.parse(ukClock.format(wall).replace(' ', 'T') + ':00Z');
  return new Date(wall - (shown - wall)).toISOString();
}

/**
 * bet365 prices from fixtures.csv, in the shape of Unibet events. This is the price the
 * historical test used, and it does not depend on Unibet answering.
 */
export const fileEvents = (early: Match[]): Event[] =>
  early.flatMap((m) => {
    const kickoff = kickoffOf(m);
    if (!kickoff) return [];
    return [
      {
        id: [m.league, m.date, m.home].join('|'),
        league: m.league,
        home: m.home,
        away: m.away,
        names: [clubLabel(m.league, m.home), clubLabel(m.league, m.away)],
        kickoff,
        date: m.date,
        prices: Object.fromEntries(
          sides.flatMap((side) => {
            const odd = m.prices['B365' + side];
            return odd ? [[side, odd]] : [];
          }),
        ),
        observedAt: null,
      },
    ];
  });

export type Predict = (match: Match) => Prediction;
/** Both versions of the closing price model, on everything known before `before`. */
export function predictors(season: Match[], before: string): { v1: Predict; v2: Predict } {
  const forms = new Map(leagues.map((l) => [l, replay(l, season, before)]));
  const markets = new Map(leagues.map((l) => [l, replayMarket(l, season, before)]));
  return {
    v1: (m) => closing(forms.get(m.league)!, m),
    v2: (m) => closing2(forms.get(m.league)!, markets.get(m.league)!, m),
  };
}
/** The one row in fixtures.csv for this event, or undefined. */
export const earlyMatch = (early: Match[], e: Pick<Event, 'league' | 'home' | 'away' | 'date'>) => {
  const found = early.filter(
    (m) => m.league === e.league && m.home === e.home && m.away === e.away && m.date === e.date,
  );
  return found.length === 1 ? found[0] : undefined;
};
export const pricedRows = (events: Event[], early: Match[], predict: Predict): PriceRow[] =>
  events.flatMap((e) => {
    const match = earlyMatch(early, e);
    if (!match) return [];
    const model = predict(match);
    return sides.flatMap((side) => {
      const odd = e.prices[side],
        m = model[side];
      return odd && m ? [{ ...base(e), side, odd, market: m.market, p: m.p }] : [];
    });
  });

export function priceRows(
  events: Event[],
  early: Match[],
  friday: string,
  now: number,
  predict: Predict,
): Pick<PriceRecord, 'rows' | 'picks'> {
  const rows = pricedRows(upcoming(events, friday, now), early, predict);
  const value = (i: number) => rows[i].p * rows[i].odd - 1;
  const matches = new Set<string>();
  // Fixed before the trial: own competitions, odds 2–3, positive value, one outcome per match,
  // three per weekend. The other competitions are stored for a later comparison.
  const picks = rows
    .map((_, i) => i)
    .filter((i) => ownLeagues.includes(rows[i].league))
    .filter((i) => rows[i].odd >= 2 && rows[i].odd <= 3 && value(i) > 0)
    .sort((a, b) => value(b) - value(a))
    .filter((i) => !matches.has(rows[i].id) && matches.add(rows[i].id))
    .slice(0, 3);
  return { rows, picks };
}

/** Matches for the own judgement: target competitions, price 1.15–1.40. */
export const forJudgement = (row: { league: string; over: number }) =>
  ownLeagues.includes(row.league) && row.over >= 1.15 && row.over <= 1.4;

/** Average closing chances without margin, for the groups that are complete. */
export function closingChances({ prices }: Pick<Match, 'prices'>) {
  const chances: Record<string, number> = {};
  for (const group of [
    ['H', 'D', 'A'],
    ['>2.5', '<2.5'],
  ])
    fair(group.map((o) => prices['AvgC' + o])).forEach((chance, i) => {
      if (Number.isFinite(chance)) chances[group[i]] = chance;
    });
  return chances;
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
    out[row.id] = { goals: found[0].goals!, closing: closingChances(found[0]) };
  }
  return out;
}

export const storeName = (context: string) =>
  context === 'production' ? 'matchday-friday-v1' : 'matchday-friday-test';

/** One reader with the same cache keys and refresh moments as the app. */
function sourceReader() {
  const config = serverConfig();
  const repo = new Repository(config.supabaseUrl, config.supabaseKey);
  const service = new FootballService(new FreeFootballProvider(config.season), repo);
  const read = async (
    url: string,
    key = 'free-football:source:v1:' + url,
    ttl = footballDataTtl(),
  ) => parseMatches((await service.cached(key, ttl, () => downloadSource(url))).text);
  const year = String(config.season).slice(-2) + String(config.season + 1).slice(-2);
  return { read, year };
}
/** Results and prices of this season. */
export async function seasonFiles(
  of: readonly string[] = leagues,
  { read, year } = sourceReader(),
) {
  const season: Match[] = [];
  for (const league of of)
    season.push(...(await read(`https://www.football-data.co.uk/mmz4281/${year}/${league}.csv`)));
  return season;
}
export async function sources() {
  const reader = sourceReader();
  return { season: await seasonFiles(leagues, reader), source: reader.read };
}
export const fixturesUrl = 'https://www.football-data.co.uk/fixtures.csv';

export async function runFriday(
  { friday, mode }: { friday: string; mode: Mode },
  context: string,
  /** Called once, when the list for the own judgement has just been stored. */
  onList: (matches: number) => Promise<void> = async () => {},
) {
  const store = getStore({ name: storeName(context), consistency: 'strong' });
  const { season, source } = await sources();
  const key = `${friday}/${mode}`;
  // Without rows the next slot may try again; nothing is filled in afterwards.
  const save = async (
    name: string,
    version: string,
    content: Omit<Meta, 'version' | 'friday' | 'recordedAt'> & { rows: unknown[] },
  ) => {
    console.log('Friday trial', friday, name, content.rows.length);
    if (!content.rows.length) return false;
    const { modified } = await store.setJSON(
      `${friday}/${name}`,
      { version, friday, recordedAt: new Date().toISOString(), ...content },
      { onlyIfNew: true },
    );
    return modified;
  };
  const early = mode === 'prices' ? await source(fixturesUrl) : [];
  // First, because Unibet may refuse. Model 2 with the same rule, scored on its own.
  if (mode === 'prices' && !(await store.get(`${friday}/bet365`, { type: 'json' })))
    await save('bet365', version2, {
      unmapped: [],
      failed: [],
      ...priceRows(fileEvents(early), early, friday, Date.now(), predictors(season, friday).v2),
    });
  if (mode !== 'settle' && !(await store.get(key, { type: 'json' }))) {
    const { events, unmapped, failed } = await weekendEvents(
      Date.now(),
      Date.parse(shift(friday, 5)),
    );
    if (mode === 'goals') {
      const rows = goalsRows(events, season, friday, Date.now());
      const stored = await save('goals', version, { unmapped, failed, rows });
      const mine = rows.filter(forJudgement).length;
      if (stored && mine) await onList(mine);
    } else {
      // Same matches, same Unibet prices, same rule: only the model differs.
      const { v1, v2 } = predictors(season, friday);
      const now = Date.now();
      await save('prices2', version2, {
        unmapped,
        failed,
        ...priceRows(events, early, friday, now, v2),
      });
      await save('prices', version, {
        unmapped,
        failed,
        ...priceRows(events, early, friday, now, v1),
      });
    }
  }

  // Settle this and the previous weekends until every match has a result (at most five weeks).
  for (let week = 0; week < 5; week++) {
    const day = shift(friday, -7 * week);
    const old = (await store.get(`${day}/results`, { type: 'json' })) as Results | null;
    if (old?.complete) continue;
    const records = (await Promise.all(
      ['goals', 'prices', 'prices2', 'bet365'].map((m) =>
        store.get(`${day}/${m}`, { type: 'json' }),
      ),
    )) as ({ rows: Base[] } | null)[];
    const rows = records.flatMap((r) => r?.rows ?? []);
    if (!rows.length) continue;
    const matches = { ...old?.matches, ...outcomes(rows, season) };
    if (!Object.keys(matches).length) continue;
    await store.setJSON(`${day}/results`, {
      checkedAt: new Date().toISOString(),
      complete:
        // The other two may be missing: they started later or had no file.
        !!records[0] &&
        !!records[1] &&
        rows.every((r) => matches[r.id]) &&
        Date.parse(day) < Date.now() - 4 * 86400000,
      matches,
    } satisfies Results);
  }
}
