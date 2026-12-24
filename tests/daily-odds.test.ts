import { expect, it } from 'vitest';
import { dailyStatus, runDaily } from '../server/friday/daily';
import type { Event } from '../server/friday/unibet';
import { dailyStatus as statusText } from '../src/components/FollowUpPage';

const now = Date.parse('2027-01-08T06:20:00Z');
const event = (id: string, prices: Event['prices']): Event => ({
  id,
  league: 'E0',
  home: 'Hull',
  away: 'Leeds',
  names: ['Hull City', 'Leeds United'],
  kickoff: '2027-01-09T15:00:00.000Z',
  date: '2027-01-09',
  prices,
  observedAt: '2027-01-08T06:20:10.000Z',
});
function memory() {
  const data = new Map<string, unknown>();
  return {
    get: async (key: string) => structuredClone(data.get(key) ?? null),
    list: async () => ({ blobs: [...data.keys()].map((key) => ({ key })) }),
    setJSON: async (key: string, value: unknown) => {
      data.set(key, value);
      return { modified: true };
    },
  };
}

it('stores one record per day and only completes a partial one', async () => {
  const store = memory() as never;
  let calls = 0;
  const run = (events: Event[], failed: string[] = [], at = now) =>
    runDaily(store, async () => (calls++, { events, unmapped: [], failed }), at);
  expect(await dailyStatus(store)).toEqual({ days: 0, last: null });
  await run([event('1', { H: 2 }), event('2', {})], ['SP1']);
  expect((await dailyStatus(store)).last!.matches).toBe(1);
  await run([], ['E0']);
  expect((await dailyStatus(store)).last!.matches).toBe(1);
  await run([event('1', { H: 2 }), event('2', { H: 3 })]);
  await run([event('1', { H: 9 })]);
  expect(calls).toBe(3);
  expect(await dailyStatus(store)).toMatchObject({ days: 1, last: { matches: 2 } });
  await run([event('1', { H: 2.1 })], [], now + 86400000);
  expect((await dailyStatus(store)).days).toBe(2);
});

it('warns after two days without odds', () => {
  const last = { recordedAt: new Date(now).toISOString(), matches: 180 };
  expect(statusText({ days: 1, last }, now + 86400000)).toEqual({
    state: 'running',
    text: '1 dag bewaard · laatst 8 jan, 180 wedstrijden',
  });
  expect(statusText({ days: 1, last }, now + 3 * 86400000)?.state).toBe('warning');
});
