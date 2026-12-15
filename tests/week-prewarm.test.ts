import { expect, it, vi } from 'vitest';
import { futureProgramDates, prepareWeek } from '../server/program-prewarm';
import type { FootballDataProvider } from '../server/providers/provider';
import { Repository } from '../server/repositories/supabase';
import { FootballService } from '../server/service';
import { demoFixtures } from '../src/demo/data';
import type { Fixture } from '../src/domain/models';

it.each([
  ['2026-03-27', '2026-03-28 2026-03-29 2026-03-30 2026-03-31 2026-04-01 2026-04-02 2026-04-03'],
  ['2026-10-23', '2026-10-24 2026-10-25 2026-10-26 2026-10-27 2026-10-28 2026-10-29 2026-10-30'],
  ['2026-12-29', '2026-12-30 2026-12-31 2027-01-01 2027-01-02 2027-01-03 2027-01-04 2027-01-05'],
])('prepares seven consecutive Brussels calendar days after %s', (date, expected) => {
  expect(futureProgramDates(date)).toEqual(expected.split(' '));
});

const dates = ['2026-12-18', '2026-12-19', '2026-12-20'];
const key = (date: string) => 'test:2026:fixtures:' + date;

function setup() {
  const repo = {
    lock: vi.fn(async (_key: string) => true),
    extendLock: vi.fn(),
    unlock: vi.fn(),
    saveFixtures: vi.fn(async (rows: Fixture[]) =>
      rows.map((row) => ({ ...row, id: 'canonical-' + row.id })),
    ),
    cachePrograms: vi.fn(),
  };
  const service = new FootballService(
    { cacheNamespace: 'test:2026' } as FootballDataProvider,
    repo as unknown as Repository,
  );
  return { repo, service };
}

it('publishes canonical fixtures and empty days in one batch under a separate worker lock', async () => {
  const { repo, service } = setup();
  const rows = [dates[0], dates[2]].map((sourceDate) => ({
    ...demoFixtures(sourceDate)[0],
    sourceDate,
  }));
  const load = vi.fn(async () => rows);
  const saved = await service.prepareFuturePrograms(dates, load);
  expect(repo.lock).toHaveBeenCalledOnce();
  const lock = repo.lock.mock.calls[0][0];
  expect(dates.map(key)).not.toContain(lock);
  expect(repo.extendLock).toHaveBeenCalledExactlyOnceWith(lock, expect.any(Number));
  expect(repo.unlock).toHaveBeenCalledExactlyOnceWith(lock);
  expect(load).toHaveBeenCalledExactlyOnceWith(dates);
  expect(repo.saveFixtures).toHaveBeenCalledExactlyOnceWith(rows);
  const canonical = rows.map((row) => ({ ...row, id: 'canonical-' + row.id }));
  expect(saved).toEqual(canonical);
  expect(repo.cachePrograms).toHaveBeenCalledExactlyOnceWith(
    [
      { key: key(dates[0]), fixtures: [canonical[0]] },
      { key: key(dates[1]), fixtures: [] },
      { key: key(dates[2]), fixtures: [canonical[1]] },
    ],
    300,
  );
});

it('skips a busy week without touching another worker’s lease', async () => {
  const { repo, service } = setup();
  repo.lock.mockResolvedValue(false);
  const load = vi.fn();
  expect(await service.prepareFuturePrograms(dates, load)).toBeNull();
  expect(load).not.toHaveBeenCalled();
  expect(repo.extendLock).not.toHaveBeenCalled();
  expect(repo.unlock).not.toHaveBeenCalled();
  expect(repo.cachePrograms).not.toHaveBeenCalled();
});

it('releases the worker lock on source failure without replacing any day', async () => {
  const { repo, service } = setup();
  const load = vi.fn().mockRejectedValue(new Error('source unavailable'));
  await expect(service.prepareFuturePrograms(dates, load)).rejects.toThrow('source unavailable');
  expect(repo.saveFixtures).not.toHaveBeenCalled();
  expect(repo.cachePrograms).not.toHaveBeenCalled();
  expect(repo.unlock).toHaveBeenCalledExactlyOnceWith(repo.lock.mock.calls[0][0]);
});

it('can independently disable the week or just the prices', async () => {
  const { service, repo } = setup();
  const primary = { fixtures: vi.fn(async () => [demoFixtures('2026-12-19')[0]]) };
  try {
    vi.stubEnv('WEEK_PREWARM_ENABLED', 'false');
    expect(await prepareWeek(service, primary, '2026-12-14')).toEqual({ skipped: true });
    expect(repo.lock).not.toHaveBeenCalled();
    vi.stubEnv('WEEK_PREWARM_ENABLED', 'true');
    vi.stubEnv('ODDS_PREWARM_ENABLED', 'false');
    expect(await prepareWeek(service, primary, '2026-12-14')).toEqual({
      days: 7,
      fixtures: 1,
      odds: undefined,
      previews: { skipped: true },
    });
    expect(primary.fixtures).toHaveBeenCalledExactlyOnceWith(futureProgramDates('2026-12-14'));
  } finally {
    vi.unstubAllEnvs();
  }
});

it('writes all days in one request and shares the expiry with visitor reads', async () => {
  const read = vi.fn(
    async (_url: unknown, _init?: RequestInit) => new Response(null, { status: 201 }),
  );
  vi.stubGlobal('fetch', read);
  vi.useFakeTimers({ toFake: ['Date'] });
  try {
    const db = new Repository('https://test.supabase.co', 'test');
    const entries = dates.map((date) => ({
      key: key(date),
      fixtures: date === dates[0] ? demoFixtures(date) : [],
    }));
    await db.cachePrograms(entries, 300);
    expect(JSON.parse(String(read.mock.calls[0][1]?.body))).toEqual(
      entries.map((row) => ({
        cache_key: row.key,
        data: row.fixtures,
        expires_at: new Date(Date.now() + 300000).toISOString(),
      })),
    );
    for (const row of entries) expect(await db.cached(row.key)).toEqual(row.fixtures);
    expect(read).toHaveBeenCalledOnce();
  } finally {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  }
});
