import { afterEach, expect, it, vi } from 'vitest';
import { storedListPrices, unibetOdds } from '../server/providers/unibet';
import { FootballService } from '../server/service';
import { demoFixtures } from '../src/demo/data';
import { competitionLeague, competitions } from '../src/domain/competitions';
import { spanishClubs } from '../src/domain/spanish-clubs';
import { programPrices } from '../src/analysis/program-prices';

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

// Two LaLiga fixtures with complete 1/X/2 prices in the league list.
function setup() {
  const clubs = Object.keys(spanishClubs);
  const start = (h: number) => new Date(Date.now() + h * 3600000).toISOString();
  const events = [1, 2].map((id) => ({
    id,
    homeName: clubs[2 * id],
    awayName: clubs[2 * id + 1],
    start: start(id + 2),
    state: 'NOT_STARTED',
    sport: 'FOOTBALL',
    groupId: competitions.SP1.group,
  }));
  const base = demoFixtures('2026-09-14')[0];
  const fixtures = events.map((event) => ({
    ...base,
    id: `f-${event.id}`,
    league: competitionLeague('SP1'),
    kickoff: event.start,
    sourceDate: event.start.slice(0, 10),
    status: 'scheduled' as const,
    home: { ...base.home, name: event.homeName },
    away: { ...base.away, name: event.awayName },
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
              id: 10 * event.id + 1,
              type: 'OT_ONE',
              status: 'OPEN',
              odds: 2100,
              changedDate: '2026-09-13T09:00:00Z',
            },
            {
              id: 10 * event.id + 2,
              type: 'OT_CROSS',
              status: 'OPEN',
              odds: 3300,
              changedDate: '2026-09-13T09:00:00Z',
            },
            {
              id: 10 * event.id + 3,
              type: 'OT_TWO',
              status: 'OPEN',
              odds: 3500,
              changedDate: '2026-09-13T09:00:00Z',
            },
          ],
        },
      ],
    })),
  };
  return { events, fixtures, list };
}

// Store the league list the way the regular program odds request does.
async function storeList(list: unknown, fixtures: unknown[]) {
  const store = new Map<string, unknown>();
  vi.stubGlobal('fetch', async (url: string) =>
    url.includes('listView/') ? Response.json(list) : new Response(null, { status: 404 }),
  );
  const writer = {
    async cached<T>(key: string, _ttl: number, loader: () => Promise<T>) {
      if (!store.has(key)) store.set(key, await loader());
      return store.get(key) as T;
    },
  } as FootballService;
  await unibetOdds(writer, fixtures as never, 'program');
  vi.unstubAllGlobals();
  return store;
}

it('reads complete stored list prices in one bulk read, without locks or bookmaker requests', async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-09-13T10:00:00Z'));
  const { fixtures, list } = setup();
  const store = await storeList(list, fixtures);
  const fetch = vi.fn();
  vi.stubGlobal('fetch', fetch);
  const preload = vi.fn(async () => new Set<string>());
  const lock = vi.fn();
  const service = {
    repo: {
      preloadProviderCache: preload,
      cached: async (key: string) => store.get(key) ?? null,
      lock,
    },
  } as unknown as FootballService;
  const result = await storedListPrices(service, fixtures as never);
  expect(fetch).not.toHaveBeenCalled();
  expect(lock).not.toHaveBeenCalled();
  expect(result.complete).toBe(true);
  expect(result.quotes).toHaveLength(6);
  // Observation time is the original source read, not this request.
  expect(new Set(result.quotes.map((q) => q.observedAt)).size).toBe(1);
  const report = {
    source: 'x',
    kind: 'feed' as const,
    fetchedAt: '',
    quotes: result.quotes,
    message: '',
  };
  expect(programPrices(fixtures[0] as never, report).bookmaker).toBe('Unibet België');
  expect(Object.keys(programPrices(fixtures[1] as never, report).quotes)).toHaveLength(3);
});

it('reports incomplete coverage when a list is missing or a fixture has no listed prices', async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-09-13T10:00:00Z'));
  const { fixtures, list } = setup();
  const empty = { repo: { cached: async () => null } } as unknown as FootballService;
  expect(await storedListPrices(empty, fixtures as never)).toEqual({ quotes: [], complete: false });
  list.events[1].betOffers = [];
  const store = await storeList(list, fixtures);
  const partial = {
    repo: { cached: async (key: string) => store.get(key) ?? null },
  } as unknown as FootballService;
  const result = await storedListPrices(partial, fixtures as never);
  expect(result.complete).toBe(false);
  expect(result.quotes.map((q) => q.eventId)).toEqual(['1', '1', '1']);
});

it('returns the program on time when the price read is slow or fails, and skips days without upcoming matches', async () => {
  const { fixtures } = setup();
  const slow = {
    cached: () => new Promise((resolve) => setTimeout(() => resolve(null), 2000)),
  };
  const service = new FootballService({ name: 'test' } as never, slow as never);
  service.fixtures = async () => fixtures as never;
  const started = Date.now();
  expect(await service.program('2026-09-13', 50)).toEqual({ fixtures, prices: null });
  expect(Date.now() - started).toBeLessThan(1000);
  const failing = new FootballService(
    { name: 'test' } as never,
    {
      cached: async () => {
        throw new Error('database down');
      },
    } as never,
  );
  failing.fixtures = async () => fixtures as never;
  expect(await failing.program('2026-09-13')).toEqual({ fixtures, prices: null });
  const past = fixtures.map((f) => ({
    ...f,
    status: 'finished' as const,
    kickoff: '2026-01-01T12:00:00Z',
  }));
  const none = new FootballService({ name: 'test' } as never, slow as never);
  none.fixtures = async () => past as never;
  expect(await none.program('2026-01-01')).toEqual({ fixtures: past, prices: null });
});

it('does not re-query competition lists already missing from the bulk result', async () => {
  const { fixtures } = setup();
  const cached = vi.fn(async () => null);
  const preloadProviderCache = vi.fn(async (keys: string[]) => new Set(keys));
  const service = { repo: { cached, preloadProviderCache } } as unknown as FootballService;
  fixtures[1].league = competitionLeague('E0');
  expect(await storedListPrices(service, fixtures)).toEqual({ quotes: [], complete: false });
  expect(preloadProviderCache).toHaveBeenCalledOnce();
  expect(cached).not.toHaveBeenCalled();
});
