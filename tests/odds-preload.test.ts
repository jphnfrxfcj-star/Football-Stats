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
