import { afterEach, expect, it, vi } from 'vitest';
import { championsEnabled, championsDay, refreshChampions } from '../server/champions';
import { Repository } from '../server/repositories/supabase';
import type { ChampionsMatch } from '../src/domain/champions';
import handler from '../netlify/functions/api';
import type { Context } from '@netlify/functions';

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});
const date = '2026-12-09';
it('keeps demo, missing keys and rollback out of the CL feed', async () => {
  const env = { DEMO_MODE: 'false', FOOTBALL_DATA_ORG_KEY: 'example' };
  expect(championsEnabled(env)).toBe(true);
  expect(championsEnabled({ ...env, CHAMPIONS_LEAGUE_ENABLED: 'false' })).toBe(false);
  expect(championsEnabled({ DEMO_MODE: 'false' })).toBe(false);
  vi.stubEnv('DEMO_MODE', 'true');
  const read = (day: string) =>
    handler(new Request('http://localhost/api/champions-league?date=' + day), {} as Context);
  expect(await (await read(date)).json()).toMatchObject({ status: 'disabled', matches: [] });
  expect((await read('2026-02-31')).status).toBe(400);
});
it('publishes the season atomically, moves IDs, backs off and keeps the last complete schedule', async () => {
  vi.useFakeTimers().setSystemTime(new Date(date + 'T15:00:00Z'));
  const store = new Map<string, any>();
  const repo = {
    cacheReadyThrough: async () => false,
    lock: async () => true,
    unlock: vi.fn(),
    rateLimit: async () => true,
    cached: async <T>(key: string): Promise<T | null> => store.get(key) ?? null,
    cache: async (key: string, data: unknown) => {
      store.set(key, data);
    },
  };
  const fixture = { id: '1', date } as ChampionsMatch;
  const load = vi.fn(async () => [fixture]);
  const run = () => refreshChampions(repo, 2026, date, load);
  await run();
  await run();
  expect(load).toHaveBeenCalledTimes(1);
  const snapshot = () => store.get('calendar:org:CL:v1:2026');
  const first = snapshot();
  vi.advanceTimersByTime(1800000);
  load.mockResolvedValueOnce([]);
  await run();
  expect(snapshot()).toEqual({ ...first, failed: true, next: Date.now() + 1800000 });
  vi.advanceTimersByTime(1800000);
  load.mockResolvedValueOnce([{ ...fixture, date: '2026-12-10' }]);
  await run();
  expect(snapshot().days.d20261209).toBeUndefined();
  expect(snapshot().days.d20261210[0].id).toBe('1');
  expect(snapshot().failed).toBe(false);
  expect(repo.unlock).toHaveBeenCalledTimes(4);
});
it('projects only the Brussels day, distinguishing missing, empty and stale data', async () => {
  const observed = new Date().toISOString();
  const read = vi
    .fn()
    .mockResolvedValueOnce(Response.json([]))
    .mockResolvedValueOnce(
      Response.json([
        { observed, next: String(Date.now() + 10000), failed: 'false', matches: null },
      ]),
    )
    .mockResolvedValueOnce(
      Response.json([{ observed, next: '0', failed: 'false', matches: [{ id: 'one' }] }]),
    );
  vi.stubGlobal('fetch', read);
  const repo = new Repository('https://example.supabase.co', 'test');
  expect((await championsDay(repo, 2026, date)).status).toBe('unavailable');
  expect(await championsDay(repo, 2026, date)).toEqual({
    status: 'ready',
    observedAt: observed,
    matches: [],
  });
  expect((await championsDay(repo, 2026, date)).status).toBe('stale');
  expect(decodeURIComponent(String(read.mock.calls[0][0]))).toContain(
    'matches:data->days->d20261209',
  );
});
