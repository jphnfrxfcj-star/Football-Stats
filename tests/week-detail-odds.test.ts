import { afterEach, expect, it, vi } from 'vitest';
import { prepareListOdds, unibetOdds } from '../server/providers/unibet';
import type { FootballService } from '../server/service';
import { demoFixtures } from '../src/demo/data';
import { competitionLeague, competitions } from '../src/domain/competitions';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function setup(count: number) {
  const events = Array.from({ length: count }, (_, i) => ({
    id: i + 1,
    state: 'NOT_STARTED',
    homeName: 'Arsenal',
    awayName: 'Chelsea',
    groupId: competitions.E0.group,
    sport: 'FOOTBALL',
    start: new Date(Date.now() + (i + 1) * 3600000).toISOString(),
  }));
  const base = demoFixtures('2026-12-19')[0];
  const fixtures = events.map((e) => ({
    ...base,
    id: String(e.id),
    league: competitionLeague('E0'),
    home: { ...base.home, name: e.homeName },
    away: { ...base.away, name: e.awayName },
    kickoff: e.start,
    kickoffKnown: true,
    status: 'scheduled' as const,
  }));
  const values = new Map<string, unknown>();
  const preloadProviderCache = vi.fn(
    async (keys: string[]) => new Set(keys.filter((k) => !values.has(k))),
  );
  const cached = vi.fn(async (key: string, ttl: number, load: () => Promise<unknown>) => {
    if (!values.has(key)) values.set(key, await load());
    return values.get(key);
  });
  const service = { cached, repo: { preloadProviderCache } } as unknown as FootballService;
  const calls: number[] = [];
  vi.stubGlobal('fetch', async (url: string) => {
    if (url.includes('listView/'))
      return Response.json({ events: events.map((event) => ({ event })) });
    const id = Number(url.match(/event\/(\d+)\.json/)?.[1]);
    calls.push(id);
    return Response.json({
      events: [events[id - 1]],
      betOffers: [
        {
          eventId: id,
          criterion: { id: 1001642858 },
          outcomes: [{ id: 100 + id, type: 'OT_YES', status: 'OPEN', odds: 1800 }],
        },
      ],
    });
  });
  return { events, fixtures, service, calls, cached, preloadProviderCache };
}
it('prepares only matched upcoming events once, reusing cached prices on the visitor path', async () => {
  const { events, fixtures, service, calls, cached, preloadProviderCache } = setup(6);
  events[1].state = 'STARTED';
  events[2].awayName = 'Everton';
  fixtures[3].kickoffKnown = false;
  const selected = [...fixtures.slice(0, 5), fixtures[0]];
  expect(await prepareListOdds(service, selected, true)).toEqual({
    lists: 1,
    failed: 0,
    events: 2,
    failedEvents: 0,
    quotes: 2,
  });
  expect(calls).toEqual([1, 5]);
  expect(preloadProviderCache).toHaveBeenCalledOnce();
  expect(cached).toHaveBeenCalledTimes(3);
  for (const [, ttl] of cached.mock.calls) expect(ttl).toBe(300);
  const board = await unibetOdds(service, [fixtures[0], fixtures[4]]);
  expect(board.quotes.map((q) => q.eventId)).toEqual(['1', '5']);
  expect(calls).toEqual([1, 5]);
});
it('limits weekly details to the first 60 kickoffs even if the input is reversed', async () => {
  const { fixtures, service, calls } = setup(65);
  expect(await prepareListOdds(service, fixtures.reverse(), true)).toMatchObject({
    events: 60,
    failedEvents: 0,
    quotes: 60,
  });
  expect(calls.sort((a, b) => a - b)).toEqual(Array.from({ length: 60 }, (_, i) => i + 1));
});
