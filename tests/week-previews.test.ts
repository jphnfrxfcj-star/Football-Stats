import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { demoFixtures, demoMatch } from '../src/demo/data';
import { FootballService } from '../server/service';
import type { Repository } from '../server/repositories/supabase';
import type { FootballDataProvider } from '../server/providers/provider';

const dates = Array.from({ length: 7 }, (_, i) => '2026-12-' + (i + 15));
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-14T08:00:00Z'));
});
afterEach(() => {
  vi.useRealTimers();
});

function setup() {
  const fixtures = [dates[4], dates[6]].flatMap((sourceDate) =>
    demoFixtures(sourceDate).map((f) => ({
      ...f,
      sourceDate,
      refs: [{ provider: 'demo', externalId: f.id }],
    })),
  );
  const rows = fixtures.map((fixture) => ({ ...demoMatch(fixture.id)!, fixture }));
  const previewRange = vi.fn(async () => rows);
  const repo = {
    lock: vi.fn(async (_key: string) => true),
    unlock: vi.fn(),
    extendLock: vi.fn(),
    cacheReadyThrough: vi.fn(async () => false),
    cache: vi.fn(),
  };
  const service = new FootballService(
    { name: 'demo', cacheNamespace: 'test', previewRange } as unknown as FootballDataProvider,
    repo as unknown as Repository,
  );
  return { fixtures, rows, previewRange, repo, service };
}

it('shares one range read and splits both visitor caches by source date and provider identity', async () => {
  const { service, repo, previewRange, fixtures } = setup();
  const canonical = fixtures.map((f) => ({ ...f, id: 'canonical-' + f.id }));
  expect(await service.prepareWeekPreviews(dates, canonical)).toEqual({
    days: 2,
    fixtures: 8,
    incomplete: 0,
  });
  expect(previewRange).toHaveBeenCalledExactlyOnceWith(dates[0], 7);
  const keys = [dates[4], dates[6]].flatMap((date) => [
    'test:markets-data:v5:' + date + ':1',
    'test:spotlight-models:v3:' + date,
  ]);
  expect(repo.cacheReadyThrough).toHaveBeenCalledExactlyOnceWith(keys, Date.now() + 330000);
  expect(repo.cache.mock.calls.map(([key, , ttl]) => [key, ttl])).toEqual(
    keys.map((key) => [key, 900]),
  );
  for (const [index, date] of [dates[4], dates[6]].entries()) {
    const history = repo.cache.mock.calls[index * 2][1];
    const models = repo.cache.mock.calls[index * 2 + 1][1];
    expect(history.matches).toHaveLength(4);
    expect(models).toHaveLength(4);
    for (const { fixture } of history.matches)
      expect(history.fixtures[fixture].sourceDate).toBe(date);
    for (const model of models) expect(model.fixture.sourceDate).toBe(date);
  }
  expect(repo.unlock).toHaveBeenCalledExactlyOnceWith(repo.lock.mock.calls[0][0]);
});

it('skips empty, busy and still fresh weeks without reading history', async () => {
  const { service, repo, previewRange, fixtures } = setup();
  expect(await service.prepareWeekPreviews(dates, [])).toEqual({ skipped: true });
  expect(repo.lock).not.toHaveBeenCalled();
  repo.lock.mockResolvedValueOnce(false);
  expect(await service.prepareWeekPreviews(dates, fixtures)).toEqual({ skipped: true });
  expect(repo.unlock).not.toHaveBeenCalled();
  repo.cacheReadyThrough.mockResolvedValueOnce(true);
  expect(await service.prepareWeekPreviews(dates, fixtures)).toEqual({ skipped: true });
  expect(repo.unlock).toHaveBeenCalledOnce();
  expect(previewRange).not.toHaveBeenCalled();
});

it('preserves incomplete days independently and releases the lock on range failure', async () => {
  const { service, repo, previewRange, fixtures, rows } = setup();
  previewRange.mockResolvedValueOnce(rows.slice(1)).mockRejectedValueOnce(new Error('offline'));
  expect(await service.prepareWeekPreviews(dates, fixtures)).toEqual({
    days: 1,
    fixtures: 4,
    incomplete: 1,
  });
  await expect(service.prepareWeekPreviews(dates, fixtures)).rejects.toThrow('offline');
  expect(repo.cache).toHaveBeenCalledTimes(2);
  for (const [key] of repo.cache.mock.calls) expect(key).toContain(dates[6]);
  expect(repo.unlock).toHaveBeenCalledTimes(2);
});
