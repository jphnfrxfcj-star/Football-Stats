import { afterEach, expect, it, vi } from 'vitest';
import { LAST_GOOD_SECONDS, unibetOdds } from '../server/providers/unibet';
import type { FootballService } from '../server/service';
import { demoFixtures } from '../src/demo/data';
import { competitionLeague, competitions } from '../src/domain/competitions';
import { spanishClubs } from '../src/domain/spanish-clubs';
import { programPrices } from '../src/analysis/program-prices';

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function world() {
  const clubs = Object.keys(spanishClubs);
  const events = [1, 2].map((id) => ({
    id,
    homeName: clubs[2 * id],
    awayName: clubs[2 * id + 1],
    start: `2026-12-19T1${id + 2}:00:00Z`,
    state: 'NOT_STARTED',
    sport: 'FOOTBALL',
    groupId: competitions.SP1.group,
  }));
  const base = demoFixtures('2026-09-14')[0];
  const fixtures = events.map((e) => ({
    ...base,
    id: `f${e.id}`,
    league: competitionLeague('SP1'),
    kickoff: e.start,
    sourceDate: '2026-12-19',
    status: 'scheduled' as const,
    kickoffKnown: true,
    home: { ...base.home, name: e.homeName },
    away: { ...base.away, name: e.awayName },
  }));
  const list = {
    events: events.map((event) => ({
      event,
      betOffers: [
        {
          eventId: event.id,
          criterion: { id: 1001159858 },
          outcomes: [
            {
              id: event.id * 10 + 1,
              type: 'OT_ONE',
              status: 'OPEN',
              odds: 2100,
              changedDate: '2026-12-14T08:00:00Z',
            },
            {
              id: event.id * 10 + 2,
              type: 'OT_CROSS',
              status: 'OPEN',
              odds: 3300,
              changedDate: '2026-12-14T08:00:00Z',
            },
            {
              id: event.id * 10 + 3,
              type: 'OT_TWO',
              status: 'OPEN',
              odds: 3500,
              changedDate: '2026-12-14T08:00:00Z',
            },
          ],
        },
      ],
    })),
  };
  // Primary entries expire after five minutes; the last-good copy keeps its own lifetime.
  const store = new Map<string, { data: unknown; expires: number }>();
  const repo = {
    cached: async (key: string) => {
      const entry = store.get(key);
      return entry && entry.expires > Date.now() ? entry.data : null;
    },
    cache: async (key: string, data: unknown, ttl: number) =>
      void store.set(key, { data, expires: Date.now() + ttl * 1000 }),
  };
  const service = {
    repo,
    async cached<T>(key: string, ttl: number, loader: () => Promise<T>) {
      const hit = await repo.cached(key);
      if (hit !== null) return hit as T;
      const data = await loader();
      await repo.cache(key, data, ttl);
      return data;
    },
  } as unknown as FootballService;
  return { fixtures, list, service, store };
}

it('serves the last good Unibet list with its original observation time when the feed answers 410', async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-14T18:00:00Z'));
  const { fixtures, list, service } = world();
  vi.stubGlobal('fetch', async (url: string) =>
    url.includes('listView/') ? Response.json(list) : new Response(null, { status: 404 }),
  );
  const fresh = await unibetOdds(service, fixtures as never, 'program');
  expect(fresh.quotes).toHaveLength(6);
  expect(fresh.message).not.toContain('eerder opgehaald');
  // 40 minutes later the feed refuses; the five-minute entry has expired.
  vi.setSystemTime(new Date('2026-12-14T18:40:00Z'));
  vi.stubGlobal('fetch', async () => new Response(null, { status: 410 }));
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  const fallback = await unibetOdds(service, fixtures as never, 'program');
  expect(fallback.source).toContain('Unibet');
  expect(fallback.quotes).toHaveLength(6);
  expect(new Set(fallback.quotes.map((q) => q.observedAt))).toEqual(
    new Set(['2026-12-14T18:00:00.000Z']),
  );
  expect(fallback.message).toContain('eerder opgehaald');
  // The programme labels these older prices as a snapshot.
  const prices = programPrices(fixtures[0] as never, fallback, Date.now());
  expect(prices.bookmaker).toBe('Unibet België');
  expect(prices.snapshot).toBe(true);
  // Fresh prices are not labelled.
  expect(
    programPrices(fixtures[0] as never, fresh, Date.parse('2026-12-14T18:00:00Z')).snapshot,
  ).toBe(false);
});

it('does not use a last good copy older than its lifetime', async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-14T06:00:00Z'));
  const { fixtures, list, service } = world();
  vi.stubGlobal('fetch', async () => Response.json(list));
  await unibetOdds(service, fixtures as never, 'program');
  vi.setSystemTime(new Date(Date.parse('2026-12-14T06:00:00Z') + LAST_GOOD_SECONDS * 1000 + 60000));
  vi.stubGlobal('fetch', async () => new Response(null, { status: 410 }));
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  await expect(unibetOdds(service, fixtures as never, 'program')).rejects.toThrow();
});
