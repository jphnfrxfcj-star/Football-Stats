import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const date = '2026-12-19';
const fixtures = [{ id: 'fixture' }];
const prices = { complete: true, report: { quotes: [{ observedAt: '2026-12-15T11:59:30Z' }] } };
const programPath = '/api/program?date=' + date;
const fixturesPath = '/api/fixtures?date=' + date;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-15T12:00:00Z'));
  vi.stubEnv('VITE_DEMO_MODE', 'false');
  vi.resetModules();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

async function setup() {
  const calls: string[] = [];
  const fetcher = vi.fn(async (path: string) => {
    calls.push(path);
    if (path.includes('/program?')) return Response.json({ fixtures, prices });
    if (path.includes('/odds-board?')) return Response.json({ matches: [] });
    return Response.json(fixtures);
  });
  vi.stubGlobal('fetch', fetcher);
  const { prefetchScreen } = await import('../src/lib/prefetch');
  const { api } = await import('../src/api');
  return { calls, fetcher, api, prefetchScreen };
}

it('starts only the selected board and joins in-flight program data from Analyse', async () => {
  const { calls, api, prefetchScreen } = await setup();
  prefetchScreen('/', date);
  prefetchScreen('/analyse', date);
  prefetchScreen('/odds', date);
  expect(await Promise.all([api.fixtures(date), api.program(date)])).toEqual([
    fixtures,
    { fixtures, prices },
  ]);
  expect(calls).toEqual([programPath, '/api/odds-board?date=' + date + '&days=1']);
});

it('bounds Odds dates while preserving past Analyse without an odds request', async () => {
  const { calls, prefetchScreen } = await setup();
  prefetchScreen('/analyse', '2026-12-14');
  prefetchScreen('/odds', '2026-12-14');
  prefetchScreen('/odds', '2027-01-03');
  expect(calls).toHaveLength(2);
  prefetchScreen('/odds', '2026-12-28');
  expect(calls).toEqual([
    '/api/fixtures?date=2026-12-14',
    '/api/odds-board?date=2026-12-15&days=1',
    '/api/odds-board?date=2026-12-28&days=1',
  ]);
});

it('joins a pending fixtures read without caching a price-free program', async () => {
  const { calls, api } = await setup();
  const controller = new AbortController();
  const first = api.fixtures(date, controller.signal);
  const next = api.program(date);
  controller.abort();
  await expect(first).rejects.toThrow();
  expect(await next).toEqual({ fixtures, prices: null });
  expect(calls).toEqual([fixturesPath]);
  expect(await api.program(date)).toEqual({ fixtures, prices });
  expect(calls).toEqual([fixturesPath, programPath]);
});

it('keeps dates separate and uses the caller endpoint on refresh', async () => {
  const { api, calls } = await setup();
  await Promise.all([
    api.program(date),
    api.fixtures('2026-12-20'),
    api.fixtures(date, undefined, true),
  ]);
  expect(calls).toEqual([programPath, '/api/fixtures?date=2026-12-20', fixturesPath]);
});

it('falls back to the caller endpoint if the shared request fails', async () => {
  const { fetcher, api } = await setup();
  fetcher.mockResolvedValueOnce(Response.json({ error: 'unavailable' }, { status: 400 }));
  const home = api.program(date);
  const analyse = api.fixtures(date);
  await expect(home).rejects.toThrow('unavailable');
  expect(await analyse).toEqual(fixtures);
  expect(fetcher.mock.calls.map(([url]) => url)).toEqual([programPath, fixturesPath]);
});
