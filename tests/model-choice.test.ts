import { afterEach, beforeEach, expect, it, vi } from 'vitest';

beforeEach(() => {
  vi.stubEnv('VITE_DEMO_MODE', 'false');
  vi.resetModules();
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});
/** Answers with estimates of this many minutes old and counts the requests. */
async function estimates(minutes: number) {
  const answer = vi.fn(async () =>
    Response.json({
      generatedAt: new Date(Date.now() - minutes * 60_000).toISOString(),
      fixtures: {},
    }),
  );
  vi.stubGlobal('fetch', answer);
  const { modelV2Estimates } = await import('../src/lib/model-choice');
  return { answer, read: () => modelV2Estimates('2026-12-26') };
}

it('keeps Pro visible while the server and the CDN still hand out their stored copy', async () => {
  // 30 minutes on the server, one on the CDN and half a minute in the browser.
  const { answer, read } = await estimates(31.5);
  expect(await read()).not.toBeNull();
  expect(await read()).not.toBeNull();
  expect(answer).toHaveBeenCalledOnce();
});

it('refuses estimates that are really too old and asks again', async () => {
  const { answer, read } = await estimates(36);
  expect(await read()).toBeNull();
  expect(await read()).toBeNull();
  expect(answer).toHaveBeenCalledTimes(2);
});
