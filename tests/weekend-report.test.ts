import { expect, it, vi } from 'vitest';
import { readWeekends } from '../netlify/functions/weekend-report';
import { weekendStats } from '../src/domain/weekendReport';

it('orders weekends and exposes only net values, distinguishing missing and empty records', async () => {
  const friday = '2027-01-08';
  const store = {
    list: vi
      .fn()
      .mockResolvedValue({
        blobs: ['2027-01-15/missed', friday + '/results', friday + '/snapshot', 'other'].map(
          (key) => ({ key }),
        ),
      }),
    get: vi.fn(async (key: string) =>
      key.endsWith('/results')
        ? { W17: [{ net: 1.2 }, { net: null }], W10: [] }
        : { friday, version: 'weekend-w17-w10-v1', W17: [{ secret: true }, {}], W10: [] },
    ),
  };
  const rows = await readWeekends(store as unknown as Parameters<typeof readWeekends>[0]);
  expect(rows).toEqual([
    { friday, missed: false, W17: [1.2, null], W10: [] },
    { friday: '2027-01-15', missed: true, W17: [], W10: [] },
  ]);
  expect(weekendStats(rows, 'W17', 1)).toMatchObject({ bets: 1, net: 1.2, pending: 0 });
  expect(weekendStats(rows, 'W17', 2)).toMatchObject({ bets: 0, net: 0, pending: 1 });
  expect(weekendStats(rows, 'W10', 2)).toMatchObject({ skipped: 1, pending: 0 });
});
it('measures drawdown at weekend close and includes the initial balance', () => {
  const rows = [[-1], [2, -1], [-1, -1], [1.5]].map((W10) => ({
    friday: '',
    missed: false,
    W10,
    W17: [],
  }));
  expect(weekendStats(rows, 'W10', 2)).toEqual({
    bets: 6,
    wins: 2,
    net: -0.5,
    drawdown: 2,
    played: 4,
    pending: 0,
    skipped: 0,
  });
  expect(weekendStats(rows, 'W10', 1).drawdown).toBe(1);
});
