import { expect, it } from 'vitest';
import { clubName, clubNames, feeds } from '../server/friday/clubs';
import { leagues, type Match } from '../server/friday/model';
import { inWeekend, outcomes, slotAt } from '../server/friday/run';
import { eventPrices, weekendEvents } from '../server/friday/unibet';
import { handle } from '../netlify/functions/friday-judgement';
import { readFridays } from '../netlify/functions/friday-report';
import { verdictScores, type FridayWeek } from '../src/domain/fridayReport';

const offer = (criterion: number, outcomes: object[]) => ({
  eventId: 7,
  criterion: { id: criterion },
  outcomes: outcomes.map((o) => ({ status: 'OPEN', ...o })),
});
const raw = {
  betOffers: [
    offer(1001159926, [
      { type: 'OT_OVER', line: 1500, odds: 1250 },
      { type: 'OT_UNDER', line: 1500, odds: 3800 },
    ]),
    offer(1001159926, [{ type: 'OT_OVER', line: 2500, odds: 1900, status: 'SUSPENDED' }]),
    offer(1001159858, [
      { type: 'OT_ONE', odds: 2100 },
      { type: 'OT_CROSS', odds: 3400 },
    ]),
    offer(999, [{ type: 'OT_OVER', line: 1500, odds: 9000 }]),
  ],
};
const goals = {
  version: 'vrijdag-v1',
  friday: '2027-01-08',
  recordedAt: '2027-01-08T11:01:00Z',
  unmapped: [],
  failed: [],
  rows: [
    {
      id: '7',
      league: 'E0',
      home: 'Hull',
      away: 'Leeds',
      names: ['Hull City', 'Leeds United'],
      kickoff: '2027-01-09T15:00:00.000Z',
      date: '2027-01-09',
      over: 1.25,
      under: 3.8,
      market: 0.75,
      p: 0.8,
      pick: false,
    },
  ],
};
function memory(initial: Record<string, unknown> = {}) {
  const data = new Map(Object.entries(initial));
  let version = 0;
  const etags = new Map<string, string>();
  return {
    data,
    get: async (key: string) => structuredClone(data.get(key) ?? null),
    list: async () => ({ blobs: [...data.keys()].map((key) => ({ key })) }),
    getWithMetadata: async (key: string) =>
      data.has(key) ? { data: structuredClone(data.get(key)), etag: etags.get(key) } : null,
    setJSON: async (
      key: string,
      value: unknown,
      options: { onlyIfNew?: boolean; onlyIfMatch?: string } = {},
    ) => {
      if (options.onlyIfNew && data.has(key)) return { modified: false };
      if (options.onlyIfMatch && options.onlyIfMatch !== etags.get(key)) return { modified: false };
      data.set(key, value);
      etags.set(key, 'v' + ++version);
      return { modified: true };
    },
  };
}
const code = '3f2c1b7e-9a4d-4c55-8f0a-1d2e3f4a5b6c';
const request = (body?: object, id = code) =>
  new Request('https://x/proef/oordeel', {
    method: body ? 'POST' : 'GET',
    headers: { 'x-proef-code': id },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });

it('maps every division and never guesses a club', () => {
  expect(Object.keys(feeds).sort()).toEqual([...leagues].sort());
  for (const league of leagues) expect(clubNames(league).length).toBeGreaterThan(10);
  expect(clubName('F1', 'PSG')).toBe('Paris SG');
  expect(clubName('T1', 'Kasımpaşa')).toBe('Kasimpasa');
  expect(clubName('E1', 'Arsenal')).toBeNull();
});
it('reads only open reviewed markets and reports unknown clubs', async () => {
  expect(eventPrices(raw, '7')).toEqual({ '>1.5': 1.25, '<1.5': 3.8, H: 2.1, D: 3.4 });
  const event = (id: number, homeName: string) => ({
    event: {
      id,
      homeName,
      awayName: 'Leeds United',
      start: '2027-01-09T15:00:00Z',
      state: 'NOT_STARTED',
      sport: 'FOOTBALL',
      groupId: 1000094985,
    },
  });
  const result = await weekendEvents(
    Date.parse('2027-01-08'),
    Date.parse('2027-01-13'),
    async (path) => {
      if (path.startsWith('betoffer')) return raw;
      if (path.includes('serie_b')) throw Error('410');
      return {
        events: path.includes('premier_league') ? [event(7, 'Hull City'), event(8, 'X')] : [],
      };
    },
  );
  expect(result.events).toHaveLength(1);
  expect(result.events[0]).toMatchObject({ id: '7', home: 'Hull', prices: { '>1.5': 1.25 } });
  expect(result.unmapped).toEqual(['E0: X - Leeds United']);
  expect(result.failed).toEqual(['I2']);
});
it('asks match by match when Unibet cuts an answer off', async () => {
  const club = (id: number, homeName: string, awayName: string) => ({
    event: {
      id,
      homeName,
      awayName,
      start: '2027-01-09T15:00:00Z',
      state: 'NOT_STARTED',
      sport: 'FOOTBALL',
      groupId: 1000094985,
    },
  });
  const asked: string[] = [];
  const answer = (whole: boolean) =>
    weekendEvents(Date.parse('2027-01-08'), Date.parse('2027-01-13'), async (path) => {
      if (!path.startsWith('betoffer'))
        return {
          events: path.includes('premier_league')
            ? [club(7, 'Hull City', 'Leeds United'), club(8, 'Tottenham', 'Bournemouth')]
            : [],
        };
      asked.push(path);
      const ids = path.match(/event\/([\d,]+)\.json\?type=2,6$/)![1].split(',');
      // Like Unibet: no error, the last match is missing and only `range` tells.
      return {
        betOffers: [{ ...raw.betOffers[0], eventId: Number(ids[0]) }],
        ...((ids.length > 1 || !whole) && { range: { start: 0, size: 2000, total: 7274 } }),
      };
    });
  const { events, failed } = await answer(true);
  expect(asked.map((path) => path.split('?')[0])).toEqual([
    'betoffer/event/7,8.json',
    'betoffer/event/7.json',
    'betoffer/event/8.json',
  ]);
  expect(events.map((e) => e.prices['>1.5'])).toEqual([1.25, 1.25]);
  expect(failed).toEqual([]);
  // Still cut off for one match: reported, so a later run tries again.
  expect((await answer(false)).failed).toEqual(['7', '8']);
});
it('uses fixed slots and Belgian weekend days', () => {
  expect(slotAt(Date.parse('2027-01-08T11:00:00Z'))).toEqual({
    friday: '2027-01-08',
    mode: 'goals',
  });
  expect(slotAt(Date.parse('2027-01-08T18:10:00Z'))?.mode).toBe('prices');
  expect(slotAt(Date.parse('2027-01-09T08:10:00Z'))).toEqual({
    friday: '2027-01-08',
    mode: 'prices',
  });
  expect(slotAt(Date.parse('2027-01-12T15:00:00Z'))).toEqual({
    friday: '2027-01-08',
    mode: 'settle',
  });
  expect(slotAt(Date.parse('2027-01-08T10:59:00Z'))).toBeNull();
  expect(inWeekend('2027-01-11T22:30:00Z', '2027-01-08')).toBe(true);
  expect(inWeekend('2027-01-11T23:30:00Z', '2027-01-08')).toBe(false);
});
it('settles only the exact match and removes the closing margin', () => {
  const m: Match = {
    league: 'E0',
    date: '2027-01-09',
    home: 'Hull',
    away: 'Leeds',
    goals: [2, 0],
    stats: [],
    prices: { 'AvgC>2.5': 2, 'AvgC<2.5': 1.8, AvgCH: 2 },
  };
  const row = { ...goals.rows[0], names: ['', ''] as [string, string] };
  const result = outcomes([row], [m])['7'];
  expect(result.goals).toEqual([2, 0]);
  expect(result.closing['>2.5'] + result.closing['<2.5']).toBeCloseTo(1);
  expect(result.closing.H).toBeUndefined();
  expect(result.closing['<2.5']).toBeGreaterThan(0.5);
  expect(outcomes([row], [{ ...m, date: '2027-02-09' }])).toEqual({});
});
it('stores a judgement before kickoff only, separate per code', async () => {
  const trial = memory({ '2027-01-08/goals': goals }),
    own = memory();
  const before = Date.parse('2027-01-09T14:59:00Z');
  const call = (body?: object, id?: string, now = before) =>
    handle(request(body, id), trial as never, own as never, now);
  const vote = { friday: '2027-01-08', id: '7', verdict: 'ja' };
  expect((await call(vote, 'kort')).status).toBe(400);
  expect((await call({ ...vote, id: '9' })).status).toBe(404);
  expect((await call({ ...vote, verdict: 'misschien' })).status).toBe(400);
  expect((await call(vote)).status).toBe(200);
  expect([...own.data.keys()][0]).not.toContain(code);
  expect((await (await call()).json())['2027-01-08']['7'].v).toBe('ja');
  expect(await (await call(undefined, crypto.randomUUID())).json()).toEqual({});
  expect((await call({ ...vote, verdict: 'nee' }, code, before + 60000)).status).toBe(409);
  expect((await (await call({ ...vote, verdict: null })).json())['2027-01-08']).toEqual({});
});
it('reports results and scores verdicts against the bookmaker', async () => {
  const store = memory({
    '2027-01-08/goals': goals,
    '2027-01-08/results': {
      checkedAt: '',
      complete: true,
      matches: { 7: { goals: [1, 1], closing: { '>2.5': 0.5 } } },
    },
    '2027-01-08/prices': {
      ...goals,
      rows: [{ ...goals.rows[0], side: '>2.5', odd: 2.1, market: 0.48, p: 0.5 }],
      picks: [0],
    },
    '2027-01-08/bet365': {
      ...goals,
      rows: [{ ...goals.rows[0], side: '>2.5', odd: 2.2, market: 0.48, p: 0.5 }],
      picks: [0],
    },
    '2027-01-08/prices2': { ...goals, version: 'vrijdag-v2', rows: [], picks: [] },
  });
  const weeks: FridayWeek[] = await readFridays(store as never);
  expect(weeks[0].goals![0]).toMatchObject({ home: 'Hull City', hit: true, judge: true });
  expect(weeks[0].prices![0]).toMatchObject({ hit: false });
  expect(weeks[0].prices![0].value).toBeCloseTo(0.05);
  expect(weeks[0].prices2).toEqual([]);
  expect(weeks[0].bet365![0]).toMatchObject({ odd: 2.2, hit: false });
  const [yes, , no] = verdictScores(weeks, { '2027-01-08': { 7: { v: 'ja', at: '' } } });
  expect(yes).toMatchObject({ n: 1, settled: 1, hits: 1, expected: 0.75 });
  expect(yes.net).toBeCloseTo(0.25);
  expect(no.n).toBe(0);
});
