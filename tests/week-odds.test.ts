import { afterEach, expect, it, vi } from 'vitest';
import { prepareListOdds } from '../server/providers/unibet';
import type { FootballService } from '../server/service';
import { demoFixtures } from '../src/demo/data';
import { competitionLeague, competitions, type Division } from '../src/domain/competitions';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function fixture(division: Division, days = 1) {
  return {
    ...demoFixtures('2026-09-14')[0],
    league: competitionLeague(division),
    kickoff: new Date(Date.now() + days * 86400000).toISOString(),
    kickoffKnown: true,
    status: 'scheduled' as const,
  };
}

it('skips days without a scheduled match with a known future kickoff', async () => {
  const cached = vi.fn();
  expect(
    await prepareListOdds({ cached } as unknown as FootballService, [
      fixture('E0', -1),
      { ...fixture('I1'), kickoffKnown: false },
      { ...fixture('SP1'), status: 'finished' },
    ]),
  ).toEqual({ lists: 0, failed: 0 });
  expect(cached).not.toHaveBeenCalled();
});

it('shares five-minute lists across dates, limits concurrency and isolates a broken feed', async () => {
  const preloadProviderCache = vi.fn(async (keys: string[]) => new Set(keys.slice(1)));
  const cached = vi.fn(
    async (
      _key: string,
      _ttl: number,
      load: () => Promise<unknown>,
      _table: string,
      miss: boolean,
    ) => (miss ? load() : []),
  );
  const service = { cached, repo: { preloadProviderCache } } as unknown as FootballService;
  let active = 0,
    peak = 0;
  const read = vi.fn(async (url: string) => {
    peak = Math.max(peak, ++active);
    await Promise.resolve();
    active--;
    return url.includes(competitions.SP1.unibet)
      ? new Response(null, { status: 503 })
      : Response.json({ events: [] });
  });
  vi.stubGlobal('fetch', read);
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  expect(
    await prepareListOdds(service, [
      fixture('E0'),
      fixture('SP1'),
      fixture('SP1', 5),
      fixture('F1'),
      fixture('D1'),
      fixture('I1'),
    ]),
  ).toEqual({ lists: 5, failed: 1 });
  expect(preloadProviderCache).toHaveBeenCalledOnce();
  expect(cached).toHaveBeenCalledTimes(5);
  for (const [key, ttl] of cached.mock.calls) {
    expect(key).toMatch(/^odds:unibet-be:list:v2:/);
    expect(ttl).toBe(300);
  }
  expect(peak).toBe(2);
  expect(read).toHaveBeenCalledTimes(4);
  for (const [url] of read.mock.calls) expect(url).toContain('/listView/');
});
