import { expect, it, vi } from 'vitest';
import { markVisit, previewSeconds, prewarmPace, programTtl } from '../server/activity';

/** `ago`: minutes since the last visit. */
const pace = (time: string, ago = 24 * 60) => {
  const now = Date.parse(time);
  const expires = now - ago * 60000 + 48 * 3600000;
  return prewarmPace(
    { cacheReadyThrough: vi.fn(async (_keys: string[], until: number) => expires > until) },
    now,
  );
};
async function day(ago: number) {
  let runs = 0,
    details = 0;
  for (let i = 0; i < 288; i++) {
    const time = new Date(Date.parse('2027-01-01T00:00:17Z') + i * 300000).toISOString();
    const p = await pace(time, ago);
    runs += Number(p.run);
    details += Number(p.details);
  }
  return [runs, details];
}

it('works every five minutes while someone uses the app, also at night', async () => {
  for (const time of ['2027-01-01T12:05:17Z', '2027-01-01T02:10:17Z'])
    expect(await pace(time, 29)).toEqual({ run: true, active: true, details: true });
});
it('works every half hour from 7 to 24 in Brussels without visitors', async () => {
  expect(await day(24 * 60)).toEqual([34, 9]);
  expect((await pace('2027-01-01T05:30:17Z')).run).toBe(false);
  expect((await pace('2027-01-01T06:00:17Z')).run).toBe(true);
  expect((await pace('2026-07-01T05:00:17Z')).run).toBe(true);
});
it('almost stops after two days without a visit', async () => {
  expect(await day(7 * 24 * 60)).toEqual([6, 3]);
});
it('keeps preparing when the mark cannot be read', async () => {
  const repo = { cacheReadyThrough: vi.fn(async () => Promise.reject(new Error('down'))) };
  expect((await prewarmPace(repo, Date.parse('2027-01-01T02:05:00Z'))).run).toBe(true);
});
it('keeps a prepared day longer only while nothing can change', () => {
  const now = Date.parse('2027-01-01T12:00:00Z');
  const day = (kickoff: string, status = 'scheduled') => [{ kickoff, status }];
  expect(programTtl(day('2027-01-01T20:00:00Z'), false, now)).toBe(1900);
  expect(programTtl(day('2027-01-01T20:00:00Z'), true, now)).toBe(300);
  expect(programTtl(day('2027-01-01T12:20:00Z'), false, now)).toBe(300);
  expect(programTtl(day('2027-01-01T11:00:00Z'), false, now)).toBe(300);
  expect(programTtl(day('2027-01-01T09:00:00Z', 'finished'), false, now)).toBe(1900);
  expect([previewSeconds(true), previewSeconds(false)]).toEqual([900, 1900]);
});
it('marks a visit at most once per five minutes and never fails the visitor', async () => {
  const cache = vi.fn(async () => {});
  const start = Date.parse('2030-01-01');
  await markVisit({ cache }, start);
  await markVisit({ cache }, start + 60000);
  expect(cache).toHaveBeenCalledOnce();
  const broken = vi.fn(async () => Promise.reject(new Error('down')));
  await markVisit({ cache: broken }, start + 400000);
  await markVisit({ cache }, start + 400001);
  expect(cache).toHaveBeenCalledTimes(2);
});
