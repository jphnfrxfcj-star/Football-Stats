import { expect, it } from 'vitest';
import { handle } from '../netlify/functions/price-beta';
import { betaMatches } from '../server/friday/beta';
import type { Match } from '../server/friday/model';
import { fileEvents, kickoffOf, priceRows } from '../server/friday/run';
import { weekendEvents, type Event } from '../server/friday/unibet';
import { competitionLeague, type Division } from '../src/domain/competitions';
import type { Fixture } from '../src/domain/models';
import { closingMatch } from '../src/lib/closing-prices';
import { bestPrices, fairOdd, largestMove, type BetaMatch } from '../src/domain/priceBeta';

const now = Date.parse('2027-01-08T19:00:00Z');
const kickoff = '2027-01-09T15:00:00.000Z';
const outcome = (side: string, odd: number | null, close: number, chance = 0.4) => ({
  side,
  odd,
  now: chance,
  close,
});
const match = (id: string, outcomes: BetaMatch['outcomes'], at = kickoff): BetaMatch => ({
  id,
  league: 'E0',
  home: 'Hull City',
  away: 'Leeds United',
  kickoff: at,
  outcomes,
});

it('lists one positive price per coming match within the tested range', () => {
  const rows = bestPrices(
    [
      match('1', [outcome('H', 2.6, 0.4), outcome('A', 2.7, 0.4)]),
      match('2', [outcome('H', 2.4, 0.4)]),
      match('3', [outcome('H', 6, 0.4)]),
      match('4', [outcome('H', 2.6, 0.5)], '2027-01-08T18:00:00.000Z'),
      match('5', [outcome('H', 2.8, 0.4)]),
      match('6', [outcome('H', null, 0.9)]),
    ],
    now,
  );
  expect(rows.map((r) => [r.match.id, r.side])).toEqual([
    ['5', 'H'],
    ['1', 'A'],
  ]);
  expect(largestMove(match('1', [outcome('H', 2, 0.41), outcome('A', 2, 0.37)])).side).toBe('A');
  expect(fairOdd(outcome('H', null, 0.4))).toBe(2.5);
});

function memory(initial: Record<string, unknown> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    data,
    get: async (key: string) => data.get(key) ?? null,
    getWithMetadata: async (key: string) =>
      data.has(key) ? { data: data.get(key), etag: 'e' } : null,
    setJSON: async (key: string, value: unknown) => {
      data.set(key, value);
      return { modified: true };
    },
  };
}
it('starts at most one calculation per five minutes and keeps the previous result', async () => {
  const store = memory();
  let starts = 0;
  const call = (at: number, ok = true) =>
    handle(
      store as never,
      async () => {
        starts++;
        return ok;
      },
      at,
    );
  expect(await call(now)).toMatchObject({ busy: true, data: null });
  expect(await call(now + 60000)).toMatchObject({ busy: true, data: null });
  expect(starts).toBe(1);
  const first = {
    checkedAt: new Date(now + 90000).toISOString(),
    matches: [match('1', [outcome('H', 2, 0.5)])],
  };
  store.data.set('beta/latest', first);
  expect(await call(now + 120000)).toMatchObject({ busy: false, data: first });
  expect(await call(now + 40 * 60000)).toMatchObject({ busy: true, data: first });
  expect(await call(now + 80 * 60000, false)).toMatchObject({ busy: false, data: first });
  expect(starts).toBe(3);
  // A refusal ends the waiting at once, keeps the old list and pauses new attempts.
  store.data.set('beta/started', { at: now + 90 * 60000, refused: true });
  expect(await call(now + 91 * 60000)).toMatchObject({ busy: false, data: first, refused: true });
  expect(starts).toBe(3);
  // The match page only needs the chances and starts a new run after three hours.
  const quiet = (at: number) => handle(store as never, async () => (starts++, true), at, true);
  expect(await quiet(now + 170 * 60000)).toEqual({ busy: false, data: first, refused: true });
  expect(await quiet(now + 190 * 60000)).toMatchObject({ busy: true, data: first });
  expect(starts).toBe(4);
});
it('finds a match only by both clubs, the league and the day', () => {
  const fixture = (home: string, division: Division, at = kickoff) =>
    ({
      home: { name: home },
      away: { name: 'Leeds' },
      kickoff: at,
      league: competitionLeague(division),
    }) as Fixture;
  const list = [match('1', [])];
  expect(closingMatch(list, fixture('Hull', 'E0'))?.id).toBe('1');
  expect(closingMatch(list, fixture('Everton', 'E0'))).toBeNull();
  expect(closingMatch(list, fixture('Hull', 'SP1'))).toBeNull();
  expect(closingMatch(list, fixture('Hull', 'E0', '2027-01-12T15:00:00Z'))).toBeNull();
});
it('stops after three refused lists instead of storing an empty weekend', async () => {
  let asked = 0;
  const refuse = async () => {
    asked++;
    throw Error('http-410');
  };
  await expect(weekendEvents(now, now + 86400000, refuse)).rejects.toThrow('http-410');
  expect(asked).toBe(3);
});

it('applies the same rule to any model and skips matches without one early price row', () => {
  const event = (id: string, home: string, date = '2027-01-09'): Event => ({
    id,
    league: 'E0',
    home,
    away: 'Leeds',
    names: [home, 'Leeds United'],
    kickoff,
    date,
    prices: { H: 2.5, D: 3.4, A: 2.9 },
    observedAt: null,
  });
  const early = ['Hull', 'Everton', 'Fulham', 'Arsenal'].map((home): Match => ({
    league: 'E0',
    date: '2027-01-09',
    home,
    away: 'Leeds',
    goals: null,
    stats: [],
    prices: {},
  }));
  const other: Event = { ...event('7', 'Arsenal'), league: 'E2' };
  early.push({ ...early[3], league: 'E2' });
  const events = [
    other,
    event('1', 'Hull'),
    event('2', 'Everton'),
    event('3', 'Fulham'),
    event('4', 'Arsenal'),
    event('5', 'Chelsea'),
    event('6', 'Hull', '2027-01-10'),
  ];
  const { rows, picks } = priceRows(events, early, '2027-01-08', now, (m) => ({
    H: { market: 0.4, p: m.home === 'Arsenal' ? 0.45 : 0.41 },
    D: { market: 0.3, p: 0.5 },
    A: { market: 0.3, p: 0.35 },
  }));
  // Another competition is stored but never selected.
  expect(rows).toHaveLength(15);
  expect(rows[0]).toMatchObject({ league: 'E2', p: 0.45 });
  // The draw at 3.4 has value but falls outside odds 2–3; at most three matches remain.
  expect(picks.map((i) => rows[i].id + rows[i].side)).toEqual(['4H', '1H', '2H']);
});

it('shows chances without Unibet and adds names, kickoff and prices when it answers', () => {
  expect(kickoffOf({ date: '2027-01-09', time: '15:00' })).toBe('2027-01-09T15:00:00.000Z');
  expect(kickoffOf({ date: '2027-04-10', time: '15:00' })).toBe('2027-04-10T14:00:00.000Z');
  const row = (home: string, time?: string): Match => ({
    league: 'E0',
    date: '2027-01-09',
    time,
    home,
    away: 'Leeds',
    goals: null,
    stats: [],
    prices: {},
  });
  const predict = () => ({ H: { market: 0.4, p: 0.42 }, A: { market: 0.3, p: 0.28 } });
  const early = [row('Hull', '15:00'), row('Everton', '12:30'), row('Fulham')];
  const event: Event = {
    id: '1',
    league: 'E0',
    home: 'Hull',
    away: 'Leeds',
    names: ['Hull City', 'Leeds United'],
    kickoff,
    date: '2027-01-09',
    prices: { H: 2.5 },
    observedAt: null,
  };
  const [first, second, ...rest] = betaMatches(early, [event], predict, now);
  expect(rest).toEqual([]);
  expect(first).toMatchObject({ home: 'Everton', kickoff: '2027-01-09T12:30:00.000Z' });
  expect(first.outcomes[0]).toEqual({ side: 'H', odd: null, now: 0.4, close: 0.42 });
  expect(second).toMatchObject({ home: 'Hull City', outcomes: [{ odd: 2.5 }, { odd: null }] });
  expect(betaMatches(early, [], predict, Date.parse('2027-01-10'))).toEqual([]);
});

it('selects from the bet365 file without any Unibet answer', () => {
  const early = {
    league: 'E0',
    date: '2027-01-09',
    time: '15:00',
    home: 'Man United',
    away: "Nott'm Forest",
    goals: null,
    stats: [],
    prices: { B365H: 2.2, B365D: 3.4, AvgH: 2.1 },
  };
  const [event] = fileEvents([early, { ...early, time: undefined }]);
  expect(event).toMatchObject({
    id: 'E0|2027-01-09|Man United',
    names: ['Manchester United', 'Nottingham Forest'],
    kickoff: '2027-01-09T15:00:00.000Z',
    prices: { H: 2.2, D: 3.4 },
  });
  const predict = () => ({ H: { market: 0.46, p: 0.47 } });
  const { rows, picks } = priceRows([event], [early], '2027-01-08', now, predict);
  expect(rows).toMatchObject([{ side: 'H', odd: 2.2, p: 0.47 }]);
  expect(picks).toEqual([0]);
});
