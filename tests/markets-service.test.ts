import { afterEach, expect, it, vi } from 'vitest';
import { FootballService } from '../server/service';
import { getOdds } from '../server/providers/odds';
import { packMarketHistory } from '../server/market-history';
import { demoFixtures, demoMatch } from '../src/demo/data';

vi.mock('../server/providers/odds', () => ({ getOdds: vi.fn() }));
afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

it('requests odds for the selected combination period and excludes fixtures that have started', async () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-09-13T08:00:00Z'));
  const day = (date: string) =>
    demoFixtures(date).map((fixture) => ({ ...demoMatch(fixture.id)!, fixture }));
  const stored = Object.fromEntries(
    ['2026-09-13', '2026-09-20'].map((date) => [
      `test:markets-data:v5:${date}:1`,
      packMarketHistory(day(date)),
    ]),
  );
  vi.setSystemTime(new Date('2026-09-13T23:00:00Z'));
  const service = new FootballService(
    { name: 'test', cacheNamespace: 'test' } as never,
    {
      cached: async (key: string) => stored[key] ?? (key.includes(':fixtures:') ? [] : null),
    } as never,
  );
  vi.mocked(getOdds).mockResolvedValue({
    source: 'Test',
    kind: 'feed',
    fetchedAt: new Date().toISOString(),
    message: 'Some matches could not be fetched.',
    quotes: [],
  });
  const result = await service.markets('2026-09-13', 5, 8, 80);
  expect(getOdds).toHaveBeenCalledWith(
    service,
    undefined,
    day('2026-09-20').map((m) => m.fixture),
  );
  expect(result.odds.message).toBe('Some matches could not be fetched.');
});
