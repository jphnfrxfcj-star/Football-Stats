import { afterEach, expect, it, vi } from 'vitest';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.resetModules();
});

async function live() {
  vi.stubEnv('VITE_DEMO_MODE', 'false');
  vi.resetModules();
  const calls: string[] = [];
  let release: () => void = () => {};
  const gate = new Promise<void>((resolve) => (release = resolve));
  vi.stubGlobal('fetch', async (url: string) => {
    calls.push(url);
    await gate;
    if (url.includes('/program?')) return Response.json({ fixtures: [], prices: null });
    if (url.includes('/odds-board?')) return Response.json({ matches: [] });
    return Response.json([]);
  });
  const { prefetchScreen } = await import('../src/lib/prefetch');
  const { api } = await import('../src/api');
  return { calls, release, prefetchScreen, api };
}

it('starts each screen read once and lets the screen join it, without a repeat after release', async () => {
  const { calls, release, prefetchScreen, api } = await live();
  const date = new Date().toISOString().slice(0, 10);
  prefetchScreen('/odds');
  prefetchScreen('/analyse');
  prefetchScreen('/match/free-fixture-abc');
  // Screen code is still "loading": the reads are already in flight.
  expect(calls.sort()).toEqual(
    [
      `/api/fixtures?date=${date}`,
      `/api/match/free-fixture-abc/analysis`,
      `/api/odds-board?date=${date}&days=1`,
    ].sort(),
  );
  // The screens now mount and ask for the same data through their usual API calls.
  const screens = Promise.all([
    api.oddsBoard(date, 1),
    api.fixtures(date),
    api.analysis('free-fixture-abc'),
  ]);
  release();
  await screens;
  expect(calls).toHaveLength(3);
});

it('reads the program for home and shares its fixtures with Analyse', async () => {
  const { calls, release, prefetchScreen, api } = await live();
  const date = new Date().toISOString().slice(0, 10);
  prefetchScreen('/');
  release();
  await api.program(date);
  await api.fixtures(date);
  expect(calls).toEqual([`/api/program?date=${date}`]);
});

it('does nothing in the demo', async () => {
  vi.stubEnv('VITE_DEMO_MODE', 'true');
  vi.resetModules();
  const fetch = vi.fn();
  vi.stubGlobal('fetch', fetch);
  const { prefetchScreen } = await import('../src/lib/prefetch');
  prefetchScreen('/odds');
  expect(fetch).not.toHaveBeenCalled();
});

it('expires stored prices by observation time without extending the shared fixture cache', async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  try {
    const { api } = await live();
    const date = '2026-12-19';
    const start = Date.now();
    const observedAt = new Date(start - 299000).toISOString();
    const prices = { complete: true, report: { quotes: [{ observedAt }] } };
    const fetcher = vi.fn(async (url: string) =>
      Response.json(url.includes('/program?') ? { fixtures: [], prices } : []),
    );
    vi.stubGlobal('fetch', fetcher);
    expect((await api.program(date)).prices).toEqual(prices);
    vi.setSystemTime(start + 1000);
    expect((await api.program(date)).prices).toBeNull();
    expect(fetcher).toHaveBeenCalledOnce();
    vi.setSystemTime(start + 300000);
    await api.fixtures(date);
    expect(fetcher).toHaveBeenCalledTimes(2);
  } finally {
    vi.useRealTimers();
  }
});
