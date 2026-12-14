import { afterEach, expect, it, vi } from 'vitest';
import { api } from '../../src/api';
import { modelV2Estimates } from '../../src/lib/model-choice';

vi.mock('../../src/api', () => ({ isDemo: false, api: { modelV2Estimates: vi.fn() } }));
const load = vi.mocked(api.modelV2Estimates);
const snapshot = (generatedAt: string) => ({
  generatedAt,
  modelHash: 'test',
  fixtures: {},
  markets: [],
});
afterEach(() => {
  load.mockReset();
  vi.useRealTimers();
});

it('shares reads and expires 30 minutes from generation, even for an older cached API response', async () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-12-14T12:29:59Z'));
  const day = '2026-12-14';
  const original = snapshot(day + 'T12:00:00Z');
  const updated = snapshot(day + 'T12:30:00Z');
  load.mockResolvedValueOnce(original).mockResolvedValueOnce(updated);
  expect(await Promise.all([modelV2Estimates(day), modelV2Estimates(day)])).toEqual([
    original,
    original,
  ]);
  expect(await modelV2Estimates(day)).toEqual(original);
  expect(load).toHaveBeenCalledOnce();
  vi.advanceTimersByTime(1000);
  expect(await modelV2Estimates(day)).toEqual(updated);
  expect(load).toHaveBeenCalledTimes(2);
});

it('falls back on failure, stale or invalid dates, retrying on the next read', async () => {
  const day = '2026-12-15';
  const updated = snapshot(new Date().toISOString());
  load
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce(snapshot('invalid'))
    .mockResolvedValueOnce(snapshot('2020-01-01T10:00:00Z'))
    .mockResolvedValueOnce(updated);
  for (let i = 0; i < 3; i++) expect(await modelV2Estimates(day)).toBeNull();
  expect(await modelV2Estimates(day)).toEqual(updated);
  expect(load).toHaveBeenCalledTimes(4);
});
