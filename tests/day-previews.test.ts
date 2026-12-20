import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { demoFixtures, demoMatch } from '../src/demo/data';
import { FootballService } from '../server/service';
import { prepareDayPreviews } from '../server/program-prewarm';
import { Repository } from '../server/repositories/supabase';
import type { FootballDataProvider } from '../server/providers/provider';
import { getOdds } from '../server/providers/odds';

vi.mock('../server/providers/odds', () => ({
  getOdds: vi.fn(async () => ({
    source: 'test',
    kind: 'snapshot',
    quotes: [],
    fetchedAt: new Date().toISOString(),
  })),
}));
const date = '2026-09-12';
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(date + 'T08:00:00Z'));
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});
function setup() {
  const fixtures = demoFixtures(date);
  const rows = fixtures.map((f) => demoMatch(f.id)!);
  const previewData = vi.fn(async () => rows);
  const cache = new Map<string, unknown>([['test:fixtures:' + date, fixtures]]);
  const repo = {
    lock: vi.fn(async () => true),
    unlock: vi.fn(async () => {}),
    extendLock: vi.fn(async () => {}),
    cacheReadyThrough: vi.fn(async () => false),
    cached: vi.fn(async (key: string) => cache.get(key) ?? null),
    cache: vi.fn(async (key: string, data: unknown, _ttl: number) => {
      cache.set(key, data);
    }),
  };
  const service = () =>
    new FootballService(
      { name: 'demo', cacheNamespace: 'test', previewData } as unknown as FootballDataProvider,
      repo as unknown as Repository,
    );
  return { fixtures, rows, previewData, repo, service };
}

it('prepares both visitor caches from one history read and fetches prices only on demand', async () => {
  const { service, repo, previewData, fixtures } = setup();
  expect(await prepareDayPreviews(service(), date)).toEqual({ fixtures: fixtures.length });
  expect(getOdds).not.toHaveBeenCalled();
  expect(repo.cache.mock.calls.map(([key, , ttl]) => [key, ttl])).toEqual([
    ['test:markets-data:v5:' + date + ':1', 900],
    ['test:spotlight-models:v3:' + date, 900],
  ]);
  vi.advanceTimersByTime(60000);
  const report = await service().oddsBoard(date);
  expect(report.matches).toHaveLength(fixtures.length);
  expect(report.odds.fetchedAt).toEqual(new Date().toISOString());
  await service().spotlight(date);
  expect(getOdds).toHaveBeenCalledTimes(2);
  expect(previewData).toHaveBeenCalledOnce();
  expect(repo.unlock).toHaveBeenCalledOnce();
});
it('skips fresh caches, a busy worker and days without future fixtures', async () => {
  const { service, repo, previewData } = setup();
  repo.cacheReadyThrough.mockResolvedValueOnce(true);
  expect(await prepareDayPreviews(service(), date)).toEqual({ skipped: true });
  expect(repo.cacheReadyThrough).toHaveBeenCalledWith(expect.any(Array), Date.now() + 330000);
  repo.lock.mockResolvedValueOnce(false);
  expect(await prepareDayPreviews(service(), date)).toEqual({ skipped: true });
  vi.advanceTimersByTime(86400000);
  expect(await prepareDayPreviews(service(), date)).toEqual({ skipped: true });
  expect(repo.lock).toHaveBeenCalledTimes(2);
  expect(repo.unlock).toHaveBeenCalledOnce();
  expect(previewData).not.toHaveBeenCalled();
});
it('retains previous data on missing matches, partial coverage and source errors', async () => {
  const { service, repo, previewData, rows } = setup();
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  previewData.mockResolvedValueOnce(rows.slice(1)).mockRejectedValueOnce(new Error('offline'));
  expect(await prepareDayPreviews(service(), date)).toEqual({ incomplete: true });
  expect(await prepareDayPreviews(service(), date)).toEqual({ unavailable: true });
  rows[0].availability = { status: 'partial' } as (typeof rows)[number]['availability'];
  expect(await prepareDayPreviews(service(), date)).toEqual({ incomplete: true });
  expect(repo.cache).not.toHaveBeenCalled();
  expect(repo.unlock).toHaveBeenCalledTimes(3);
});
it('checks expiry of both entries without loading their payloads', async () => {
  const read = vi.fn(async (_req: RequestInfo | URL) => Response.json([{ cache_key: 'a' }]));
  vi.stubGlobal('fetch', read);
  const db = new Repository('https://test.supabase.co', 'test');
  expect(await db.cacheReadyThrough(['a', 'b'], Date.now())).toBe(false);
  const url = new URL(String(read.mock.calls[0][0]));
  expect(url.searchParams.get('select')).toBe('cache_key');
  expect(url.searchParams.get('expires_at')).toBe('gt.' + new Date().toISOString());
});

it.each(['oddsBoard', 'spotlight'] as const)(
  'starts free prices while %s history is pending',
  async (method) => {
    vi.stubEnv('ODDS_API_KEY', '');
    const { service, repo, rows, previewData } = setup();
    Object.assign(repo, { log: vi.fn(async () => {}) });
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    previewData.mockImplementation(async () => {
      await gate;
      return rows;
    });
    const response = service()[method](date);
    await vi.waitFor(() => expect(getOdds).toHaveBeenCalledOnce());
    release();
    await response;
    expect(getOdds).toHaveBeenCalledOnce();
    vi.unstubAllEnvs();
  },
);

it('does not wait for a slow optional fixture read when history is ready', async () => {
  const { service, repo } = setup();
  await prepareDayPreviews(service(), date);
  const svc = service();
  const original = repo.cached.getMockImplementation()!;
  repo.cached.mockImplementation((key) =>
    key.includes('fixtures:') ? new Promise(() => {}) : original(key),
  );
  expect((await svc.oddsBoard(date)).matches).toHaveLength(4);
});
