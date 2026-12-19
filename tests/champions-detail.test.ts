import { afterEach, expect, it, vi } from 'vitest';
import { reportFor, championsPrices } from '../server/champions-detail';
import { cacheKey, type Snapshot } from '../server/champions';
import type { ChampionsMatch, HistoryMatch } from '../src/domain/champions';
const match: ChampionsMatch = {
  date: '2027-01-19',
  id: '1',
  homeId: '86',
  awayId: '57',
  home: 'Real Madrid',
  away: 'Arsenal',
  score: null,
  status: 'scheduled',
  phase: 'league-phase',
  kickoff: '2027-01-19T20:00:00Z',
  leg: null,
  extraTime: null,
  penalties: null,
};
function snapshot(): Snapshot {
  return {
    failed: false,
    next: Date.now() + 86400000,
    observedAt: new Date().toISOString(),
    days: {
      d20270119: [match],
      d20270120: [{ ...match, date: '2027-01-20', kickoff: '2027-01-20T20:00:00Z', id: '2' }],
    },
  };
}
afterEach(() => vi.useRealTimers());
it('uses only earlier CL games, filters on exact IDs and limits form but retains meetings', () => {
  const data = snapshot();
  data.days.d20260912 = [
    { ...match, date: '2026-09-12', status: 'finished', id: '3', score: [0, 0] },
  ];
  data.days.d20270120[0].status = 'finished';
  data.days.d20270120[0].score = [9, 9];
  const old: HistoryMatch = { ...match, score: [1, 0], date: '2024-01-01' };
  const archive = [
    ...Array.from({ length: 6 }, (_, i) => ({ ...old, date: '2024-01-0' + (i + 1) })),
    { ...old, homeId: null, awayId: null, date: '2025-01-01' },
    { ...old, date: '2020-01-01' },
  ];
  const report = reportFor(data, 2026, '1', archive)!;
  expect(report.home).toHaveLength(5);
  expect(report.home[0].score).toEqual([0, 0]);
  expect(report.away[1].date).toBe('2024-01-06');
  expect(report.meetings).toHaveLength(7);
  expect(reportFor(data, 2026, '99', archive)).toBeNull();
});
it('shares a single protected list, retains timestamps on failure and drops expired or rescheduled quotes', async () => {
  vi.useFakeTimers().setSystemTime(new Date('2027-01-19T11:00:00Z'));
  const data = snapshot();
  const values = new Map<string, unknown>([[cacheKey(2026), data]]);
  const repo = {
    cached: async <T>(key: string) => (values.get(key) as T) ?? null,
    cache: async (key: string, value: unknown) => {
      values.set(key, value);
    },
    lock: vi.fn(async () => true),
    unlock: vi.fn(async () => {}),
  };
  const p = { observedAt: data.observedAt, home: 2, draw: 3, away: 4 };
  const load = vi.fn(async () => ({ '1': p, '2': p }));
  const run = (date = match.date) => championsPrices(repo, 2026, date, load);
  expect(await run('2027-01-01')).toEqual({});
  repo.lock.mockResolvedValueOnce(false);
  await expect(run()).rejects.toThrow('bijgewerkt');
  expect(repo.unlock).not.toHaveBeenCalled();
  expect(await run()).toEqual({ '1': p });
  expect(await run('2027-01-20')).toEqual({ '2': p });
  expect(load).toHaveBeenCalledTimes(1);
  vi.advanceTimersByTime(310000);
  load.mockRejectedValue(new Error('offline'));
  expect(await run()).toEqual({ '1': p });
  data.observedAt = new Date().toISOString();
  expect(await run()).toEqual({});
  vi.advanceTimersByTime(6 * 3600000);
  load.mockResolvedValue({ '1': p, '2': p });
  expect(await run()).toEqual({});
  vi.advanceTimersByTime(3 * 3600000);
  expect(await run()).toEqual({});
  expect(repo.unlock).toHaveBeenCalledTimes(4);
});
