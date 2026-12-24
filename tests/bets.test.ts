import { expect, it } from 'vitest';
import { handle } from '../netlify/functions/bets';
import { dailyChance, settleBets } from '../server/friday/bets';
import type { DailyRecord } from '../server/friday/daily';
import type { Match } from '../server/friday/model';
import {
  betResult,
  legValue,
  marketScores,
  stakeResult,
  totalOdd,
  won,
  type Bet,
  type SettledLeg,
} from '../src/domain/bets';

const kickoff = '2027-01-09T15:00:00.000Z';
const before = Date.parse('2027-01-09T14:00:00Z');
const after = Date.parse('2027-01-12T15:00:00Z');
const leg = (extra: Partial<SettledLeg> = {}): SettledLeg => ({
  league: 'E0',
  home: 'Manchester United',
  away: 'Leeds',
  kickoff,
  side: '>1.5',
  odd: 1.25,
  ...extra,
});
const bet = (legs: SettledLeg[], stake: number | null = 10): Bet => ({
  id: String(legs.length),
  at: '',
  stake,
  legs,
});
const match: Match = {
  league: 'E0',
  date: '2027-01-09',
  home: 'Man United',
  away: 'Leeds',
  goals: [1, 1],
  stats: [],
  prices: { AvgCH: 2, AvgCD: 3.6, AvgCA: 4, 'AvgC>2.5': 1.9, 'AvgC<2.5': 1.95 },
};
const daily = (day: string, hour: string, over: number): DailyRecord => ({
  day,
  recordedAt: `${day}T${hour}:20:00.000Z`,
  failed: [],
  unmapped: [],
  rows: [
    {
      id: '1',
      league: 'E0',
      home: 'Man United',
      away: 'Leeds',
      kickoff,
      date: '2027-01-09',
      prices: { '>1.5': over, '<1.5': 4 },
      observedAt: null,
    },
  ],
});
function memory() {
  const data = new Map<string, { data: unknown; etag: string }>();
  let version = 0;
  return {
    data,
    getWithMetadata: async (key: string) => structuredClone(data.get(key) ?? null),
    setJSON: async (
      key: string,
      value: unknown,
      options: { onlyIfNew?: boolean; onlyIfMatch?: string } = {},
    ) => {
      if (options.onlyIfNew && data.has(key)) return { modified: false };
      if (options.onlyIfMatch && options.onlyIfMatch !== data.get(key)?.etag)
        return { modified: false };
      data.set(key, { data: structuredClone(value), etag: 'v' + ++version });
      return { modified: true };
    },
  };
}

it('settles every market from the final score', () => {
  const at = (home: number, away: number) =>
    (['H', 'D', 'A', '>0.5', '>1.5', '>2.5', '>3.5', '<2.5', 'BTTS'] as const).filter((s) =>
      won(s, [home, away]),
    );
  expect(at(0, 0)).toEqual(['D', '<2.5']);
  expect(at(2, 1)).toEqual(['H', '>0.5', '>1.5', '>2.5', 'BTTS']);
  expect(at(0, 2)).toEqual(['A', '>0.5', '>1.5', '<2.5']);
});
it('uses the last daily price before kickoff for Over 1.5', () => {
  const records = [daily('2027-01-09', '06', 1.2), daily('2027-01-08', '06', 1.3), null];
  expect(dailyChance(leg(), records)).toBeCloseTo(4 / 5.2);
  // A record from after kickoff is not a closing price.
  expect(dailyChance(leg(), [daily('2027-01-09', '15', 1.1), records[1]])).toBeCloseTo(4 / 5.3);
  expect(dailyChance(leg({ home: 'Hull' }), records)).toBeUndefined();
});
it('adds results and closing chances once, by reviewed club names', async () => {
  const bets = [bet([leg(), leg({ side: 'D', odd: 3.8 }), leg({ side: 'BTTS' })])];
  const asked: string[][] = [];
  const season = async (leagues: string[]) => (asked.push(leagues), [match]);
  const read = async (day: string) => (day === '2027-01-09' ? daily(day, '06', 1.2) : null);
  expect(await settleBets(bets, before, season, read)).toBe(false);
  expect(await settleBets(bets, after, season, read)).toBe(true);
  expect(await settleBets(bets, after, season, read)).toBe(false);
  expect(asked).toEqual([['E0']]);
  const [over, draw, both] = bets[0].legs;
  expect(over).toMatchObject({ hit: true });
  expect(over.close).toBeCloseTo(4 / 5.2);
  expect(draw.hit).toBe(true);
  expect(draw.close).toBeGreaterThan(0.25);
  expect(both).toMatchObject({ hit: true });
  expect(both.close).toBeUndefined();
  const open = [bet([leg({ home: 'Hull' })])];
  expect(await settleBets(open, after, season, read)).toBe(false);
  expect(open[0].legs[0].hit).toBeUndefined();
});
it('scores legs by market and money by bet', () => {
  const bets = [
    bet([leg({ hit: true, close: 0.82 }), leg({ side: 'H', odd: 2, hit: false, close: 0.45 })]),
    bet([leg({ hit: true, close: 0.78 })], 20),
    bet([leg()], 50),
    bet([leg({ hit: false })], null),
  ];
  expect(bets.map(betResult)).toEqual(['lost', 'won', 'open', 'lost']);
  expect(totalOdd(bets[0].legs)).toBe(2.5);
  expect(legValue(bets[0].legs[0])).toBeCloseTo(0.025);
  const [home, over] = marketScores(bets);
  expect(home).toMatchObject({ side: 'H', n: 1, hits: 0 });
  expect(over).toMatchObject({ side: '>1.5', n: 3, hits: 2 });
  expect(over.value).toBeCloseTo(0);
  expect(stakeResult(bets)).toEqual({ n: 2, staked: 30, net: -5 });
});
it('notes a bet only before kickoff and keeps codes apart', async () => {
  const store = memory();
  const code = '3f2c1b7e-9a4d-4c55-8f0a-1d2e3f4a5b6c';
  const call = (
    method: string,
    body?: object,
    { id = code, at = before, query = '', settle = async (_: Bet[]) => false } = {},
  ) =>
    handle(
      new Request('https://x/proef/bets' + query, {
        method,
        headers: { 'x-proef-code': id },
        ...(body ? { body: JSON.stringify(body) } : {}),
      }),
      store as never,
      settle,
      at,
    );
  const legs = [leg(), leg({ home: 'Hull', side: 'H', odd: 2.1 })];
  expect((await call('GET', undefined, { id: 'kort' })).status).toBe(400);
  expect(await (await call('GET')).json()).toEqual([]);
  expect((await call('POST', { stake: 10, legs }, { at: after })).status).toBe(409);
  expect((await call('POST', { stake: 10, legs: [legs[0], legs[0]] })).status).toBe(400);
  expect((await call('POST', { stake: 10, legs: [leg({ league: 'E3' })] })).status).toBe(400);
  expect((await call('POST', { stake: -1, legs })).status).toBe(400);
  const [saved] = (await (await call('POST', { stake: null, legs })).json()) as Bet[];
  expect(saved).toMatchObject({ stake: null, legs });
  expect([...store.data.keys()][0]).not.toContain(code);
  expect(await (await call('GET', undefined, { id: crypto.randomUUID() })).json()).toEqual([]);
  // A visit stores what was settled; a failing source leaves the list readable.
  const settle = async (bets: Bet[]) => ((bets[0].legs[0].hit = true), true);
  await call('GET', undefined, { settle });
  const fail = async () => {
    throw Error('bron');
  };
  const again = (await (await call('GET', undefined, { settle: fail })).json()) as Bet[];
  expect(again[0].legs[0].hit).toBe(true);
  expect(await (await call('DELETE', undefined, { query: '?id=' + saved.id })).json()).toEqual([]);
});
