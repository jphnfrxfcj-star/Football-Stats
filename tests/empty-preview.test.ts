import { afterEach, expect, it, vi } from 'vitest';
import { FootballService } from '../server/service';
import { getOdds } from '../server/providers/odds';
import { demoFixtures, demoMatch } from '../src/demo/data';
import type { FootballDataProvider } from '../server/providers/provider';
import type { Repository } from '../server/repositories/supabase';

vi.mock('../server/providers/odds', () => ({
  getOdds: vi.fn(async () => ({
    source: 'test',
    kind: 'feed',
    quotes: [],
    fetchedAt: new Date().toISOString(),
  })),
}));
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});
const date = '2026-12-19';
function setup(program: () => Promise<unknown>) {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-18T10:00:00Z'));
  const fixtures = demoFixtures(date);
  const matches = fixtures.map((f) => demoMatch(f.id)!);
  const provider = {
    name: 'demo',
    cacheNamespace: 'test',
    previewData: vi.fn(async () => matches),
    previewRange: vi.fn(async () => matches),
  };
  const repo = {
    cached: vi.fn(async (key: string) => (key === 'test:fixtures:' + date ? program() : null)),
    lock: vi.fn(async () => true),
    unlock: vi.fn(),
    cache: vi.fn(),
    log: vi.fn(),
  };
  const svc = new FootballService(
    provider as unknown as FootballDataProvider,
    repo as unknown as Repository,
  );
  return { svc, repo, provider };
}

it.each(['', 'comparison-key'])(
  'returns empty daily views without locks or source work (comparison %s)',
  async (key) => {
    vi.stubEnv('ODDS_API_KEY', key);
    const { svc, repo, provider } = setup(async () => []);
    expect((await svc.oddsBoard(date)).matches).toEqual([]);
    expect((await svc.spotlight(date)).checked).toBe(0);
    expect(repo.lock).not.toHaveBeenCalled();
    expect(repo.cache).not.toHaveBeenCalled();
    expect(provider.previewData).not.toHaveBeenCalled();
    expect(getOdds).not.toHaveBeenCalled();
  },
);

it('does not wait for a slow history read when the prepared program is empty', async () => {
  const { svc, repo } = setup(async () => []);
  repo.cached.mockImplementation(async (key) =>
    key.includes(':fixtures:') ? [] : new Promise(() => {}),
  );
  expect((await svc.oddsBoard(date)).matches).toEqual([]);
  expect((await svc.spotlight(date)).checked).toBe(0);
});

it.each(['missing', 'failed', 'malformed'])(
  'falls back to history when program cache is %s',
  async (mode) => {
    const { svc, provider } = setup(async () => {
      if (mode === 'failed') throw new Error('offline');
      return mode === 'missing' ? null : { length: 0 };
    });
    expect((await svc.oddsBoard(date)).matches).toHaveLength(4);
    expect((await svc.spotlight(date)).checked).toBe(4);
    expect(provider.previewData).toHaveBeenCalledTimes(2);
    expect(getOdds).toHaveBeenCalledTimes(2);
  },
);

it('does not use one empty day to suppress a multi-day request', async () => {
  const { svc, provider } = setup(async () => []);
  const later = demoFixtures('2026-12-21').map((f) => demoMatch(f.id)!);
  provider.previewRange.mockResolvedValue(later);
  // The first day is known to be empty; only the other two are read.
  expect((await svc.oddsBoard(date, 3)).matches).toHaveLength(4);
  expect(provider.previewRange).toHaveBeenCalledExactlyOnceWith('2026-12-20', 2);
});
