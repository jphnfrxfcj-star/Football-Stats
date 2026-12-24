import { it, expect, vi, afterEach } from 'vitest';
import { Repository } from '../server/repositories/supabase';
import { prepareDayOdds } from '../server/program-prewarm';
import { demoFixtures } from '../src/demo/data';
import type { FootballService } from '../server/service';
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
it('loads only distinct nonlocal keys and keeps the original database expiry', async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  const now = Date.now();
  const read = vi.fn(async () =>
    Response.json([
      {
        cache_key: 'a',
        data: [{ observedAt: now - 120000 }],
        expires_at: new Date(now + 1000).toISOString(),
      },
    ]),
  );
  vi.stubGlobal('fetch', read);
  const db = new Repository('https://test.supabase.co', 'test');
  expect(await db.preloadProviderCache(['a', 'a', 'b'])).toEqual(new Set(['b']));
  expect(read).toHaveBeenCalledOnce();
  expect(await db.cached('a')).toEqual([{ observedAt: now - 120000 }]);
  await db.preloadProviderCache(['a']);
  expect(read).toHaveBeenCalledOnce();
  vi.setSystemTime(now + 1001);
  expect(await db.preloadProviderCache(['a'])).toEqual(new Set(['a']));
  expect(read).toHaveBeenCalledTimes(2);
});
it('only prepares future known kickoffs and isolates a provider outage', async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-09-12T08:00:00Z'));
  const f = demoFixtures('2026-09-12')[0];
  const fixtures = vi.fn(async () => [
    { ...f, kickoffKnown: false },
    { ...f, kickoff: '2026-09-12T07:00:00Z' },
  ]);
  const cached = vi.fn().mockRejectedValue(new Error('offline'));
  const svc = { fixtures, cached } as unknown as FootballService;
  expect(await prepareDayOdds(svc, '2026-09-12')).toEqual({ skipped: true });
  expect(cached).not.toHaveBeenCalled();
  fixtures.mockResolvedValue([{ ...f, kickoffKnown: true, kickoff: '2026-09-12T20:00:00Z' }]);
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  expect(await prepareDayOdds(svc, '2026-09-12')).toEqual({ unavailable: true });
  expect(cached).toHaveBeenCalledOnce();
});

it('renews expiring week prices under the worker lock while visitors retain the original copy', async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  const now = Date.now();
  const key = 'odds:unibet-be:event:v3:42';
  const list = 'odds:unibet-be:list:v2:league';
  const row = (cache_key: string, ttl: number) => ({
    cache_key,
    data: [{ observedAt: now - 200000 }],
    expires_at: new Date(now + ttl).toISOString(),
  });
  vi.stubGlobal('fetch', async (url: string) => {
    const filter = new URL(url).searchParams.get('cache_key')!;
    return Response.json(
      filter.startsWith('in.')
        ? [row(key, 100000), row(list, 290000)]
        : row(filter.slice(3), 100000),
    );
  });
  const worker = new Repository('https://test.supabase.co', 'test', true);
  const visitor = new Repository('https://test.supabase.co', 'test');
  expect(await worker.preloadProviderCache([key, list])).toEqual(new Set([key]));
  expect(await worker.cached(key)).toBeNull();
  expect(await worker.cached(list)).toEqual(row(list, 0).data);
  expect(await worker.cached(key + ':last-good')).toEqual(row(key, 0).data);
  expect(await worker.cached('fixtures')).toEqual(row(key, 0).data);
  expect(await visitor.cached(key)).toEqual(row(key, 0).data);
});
it('renews the second kickoff source before a visitor finds it expired', async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  const now = Date.now();
  let left = 340000;
  vi.stubGlobal('fetch', async () =>
    Response.json({ data: ['season'], expires_at: new Date(now + left).toISOString() }),
  );
  const read = (preparing: boolean, key: string) =>
    new Repository('https://test.supabase.co', 'test', preparing).cached(key);
  const key = 'football-data-org:v1:2026:E0';
  expect(await read(true, key)).toEqual(['season']);
  // Less than one round of the five-minute worker left.
  left = 320000;
  expect(await read(true, key)).toBeNull();
  expect(await read(false, key)).toEqual(['season']);
  expect(await read(true, 'free-football:source:v1:x')).toEqual(['season']);
});
