import { afterEach, expect, it, vi } from 'vitest';
import { fetchChampionsOdds } from '../server/providers/champions-odds';
import type { ChampionsMatch } from '../src/domain/champions';

const now = '2026-12-19T13:00:00.000Z';
const match: ChampionsMatch = {
  id: 'm1',
  homeId: '10',
  awayId: '851',
  home: 'VfB Stuttgart',
  away: 'Club Brugge KV',
  date: '2027-01-19',
  kickoff: '2027-01-19T20:00:00Z',
  status: 'scheduled',
  phase: 'league-phase',
  leg: null,
  score: null,
  extraTime: null,
  penalties: null,
};
const event = {
  id: 8,
  groupId: 1000093381,
  sport: 'FOOTBALL',
  homeName: 'VfB Stuttgart',
  awayName: 'Club Brugge',
  state: 'NOT_STARTED',
  start: match.kickoff,
};
const outcomes = [
  { id: 1, type: 'OT_ONE', participantId: 1000000107, status: 'OPEN', odds: 1550 },
  { id: 2, type: 'OT_CROSS', status: 'OPEN', odds: 3800 },
  { id: 3, type: 'OT_TWO', participantId: 1000000199, status: 'OPEN', odds: 4000 },
];
const offer = { eventId: 8, criterion: { id: 1001159858 }, outcomes };
const row = { event, betOffers: [offer] };
function setup(...events: unknown[]) {
  vi.useFakeTimers().setSystemTime(new Date(now));
  const fetch = vi.fn(async () => Response.json({ events }));
  vi.stubGlobal('fetch', fetch);
  return fetch;
}
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});
it('reads one Belgian list and maps only complete, unambiguous prematch 1X2', async () => {
  const fetch = setup({}, row);
  expect(await fetchChampionsOdds([match, { ...match, id: 'm2', awayId: '65' }])).toEqual({
    m1: { home: 1.55, draw: 3.8, away: 4, observedAt: now },
  });
  expect(fetch).toHaveBeenCalledOnce();
  expect(fetch).toHaveBeenCalledWith(
    'https://eu.offering-api.kambicdn.com/offering/v2018/ubbe/listView/football/champions_league/all/all.json?lang=en_GB&market=BE',
    expect.anything(),
  );
});
it('avoids the source for unknown teams, unknown kickoffs, postponed or started fixtures', async () => {
  const fetch = setup(row);
  expect(
    await fetchChampionsOdds([
      { ...match, homeId: 'missing' },
      { ...match, kickoff: null },
      { ...match, status: 'postponed' },
      { ...match, kickoff: now },
    ]),
  ).toEqual({});
  expect(fetch).not.toHaveBeenCalled();
});
it('rejects mismatched identifiers, names, times and non-CL events', async () => {
  for (const patch of [
    { groupId: 1000094985 },
    { homeName: 'Stuttgart' },
    { state: 'STARTED' },
    { start: '2027-01-19T20:01:01Z' },
    { sport: 'TENNIS' },
  ]) {
    setup({ ...row, event: { ...event, ...patch } });
    expect(await fetchChampionsOdds([match])).toEqual({});
  }
  setup(row, row);
  expect(await fetchChampionsOdds([match])).toEqual({});
});
it('never mixes offers, prices or outcomes', async () => {
  for (const patch of [
    { eventId: 9 },
    { criterion: { id: 1001159926 } },
    { outcomes: outcomes.slice(0, 2) },
    ...[
      { status: 'SUSPENDED' },
      { odds: 1000 },
      { participantId: 1000000199 },
      { type: 'OT_TWO' },
    ].map((p) => ({ outcomes: [{ ...outcomes[0], ...p }, ...outcomes.slice(1)] })),
  ]) {
    setup({ event, betOffers: [{ ...offer, ...patch }] });
    expect(await fetchChampionsOdds([match])).toEqual({});
  }
});
it('distinguishes upstream failure from an empty active list', async () => {
  setup();
  expect(await fetchChampionsOdds([match])).toEqual({});
  setup({});
  await expect(fetchChampionsOdds([match])).rejects.toThrow();
  setup().mockResolvedValueOnce(new Response(null, { status: 410 }));
  await expect(fetchChampionsOdds([match])).rejects.toThrow();
});
