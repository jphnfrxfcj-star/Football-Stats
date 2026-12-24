import { afterEach, expect, it, vi } from 'vitest';
import type { Context } from '@netlify/functions';
import { config } from '../netlify/functions/api';
import { afterResponse, withRequestScope } from '../server/request-scope';
import { FootballService } from '../server/service';
import type { FootballDataProvider } from '../server/providers/provider';
import type { Repository } from '../server/repositories/supabase';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});
const gate = () => {
  let open = () => {};
  const wait = new Promise<void>((resolve) => (open = resolve));
  return { open, wait };
};
/** A visitor whose follow-up work is collected instead of awaited. */
const visitor = () => {
  const pending: Promise<unknown>[] = [];
  return {
    pending,
    ask: <T>(work: () => Promise<T>) =>
      withRequestScope({ waitUntil: (job) => void pending.push(job) }, work),
  };
};
function setup() {
  const steps: string[] = [];
  const stored = new Map<string, unknown>();
  const writing = gate();
  const repo = {
    cached: async (key: string) => stored.get(key) ?? null,
    lock: async () => (steps.push('lock'), true),
    unlock: async () => void steps.push('unlock'),
    log: async (_key: string, status: string) => void steps.push(status),
    cache: vi.fn(async (key: string, data: unknown) => {
      await writing.wait;
      stored.set(key, data);
      steps.push('stored');
    }),
  };
  const service = new FootballService(
    { name: 'test' } as FootballDataProvider,
    repo as unknown as Repository,
  );
  return { service, repo, steps, writing };
}

it('waits for follow-up work and passes its error on when there is no visitor', async () => {
  const steps: string[] = [];
  await afterResponse('x', async () => {
    await Promise.resolve();
    steps.push('done');
  });
  expect(steps).toEqual(['done']);
  await expect(afterResponse('x', () => Promise.reject(new Error('down')))).rejects.toThrow('down');
});

it('answers a visitor first and only logs when follow-up work fails', async () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  const { ask, pending } = visitor();
  const answer = await ask(async () => {
    await afterResponse('x', () => Promise.reject(new Error('down')));
    return 'answer';
  });
  expect(answer).toBe('answer');
  await Promise.all(pending);
  expect(warn).toHaveBeenCalledOnce();
});

it('gives the answer before it is stored and keeps the lock until then', async () => {
  const { service, steps, writing } = setup();
  const { ask, pending } = visitor();
  expect(await ask(() => service.cached('key', 60, async () => 'data'))).toBe('data');
  expect(steps).toEqual(['lock']);
  writing.open();
  await Promise.all(pending);
  expect(steps).toEqual(['lock', 'stored', 'success', 'unlock']);
  const load = vi.fn(async () => 'again');
  expect(await ask(() => service.cached('key', 60, load))).toBe('data');
  expect(load).not.toHaveBeenCalled();
});

it('never stores "not found", so an unknown match is a 404 and not a database error', async () => {
  const { service, repo, steps } = setup();
  const { ask, pending } = visitor();
  expect(await ask(() => service.cached('key', 60, async () => null))).toBeNull();
  await Promise.all(pending);
  expect(repo.cache).not.toHaveBeenCalled();
  expect(steps).toEqual(['lock', 'success', 'unlock']);
});

it('releases the lock after a failed load or a failed store', async () => {
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  const { service, repo, steps, writing } = setup();
  const { ask, pending } = visitor();
  await expect(
    ask(() => service.cached('key', 60, () => Promise.reject(new Error('source')))),
  ).rejects.toThrow('source');
  await Promise.all(pending);
  expect(steps).toEqual(['lock', 'error', 'unlock']);
  steps.length = 0;
  writing.open();
  repo.cache.mockRejectedValueOnce(new Error('full'));
  expect(await ask(() => service.cached('key', 60, async () => 'data'))).toBe('data');
  await Promise.all(pending);
  expect(steps).toEqual(['lock', 'error', 'unlock']);
});

/** The database behind the live API, with one stored day and a slow rate limit. */
async function database(allowed: boolean) {
  vi.stubEnv('DEMO_MODE', 'false');
  vi.stubEnv('FOOTBALL_PROVIDER', 'free-football');
  vi.stubEnv('FOOTBALL_SEASON', '2026');
  vi.stubEnv('SUPABASE_URL', 'https://example.supabase.co');
  vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'test');
  const calls: string[] = [];
  const limit = gate();
  vi.stubGlobal('fetch', async (input: Request | string) => {
    const url = new URL(input instanceof Request ? input.url : input);
    calls.push(url.pathname.split('/').at(-1)!);
    if (url.pathname.endsWith('check_rate_limit')) {
      await limit.wait;
      return Response.json(allowed);
    }
    if (url.pathname.endsWith('provider_cache') && url.search.includes('2026-12-26'))
      return Response.json({
        data: [{ id: 'stored' }],
        expires_at: new Date(Date.now() + 60000).toISOString(),
      });
    return Response.json(null);
  });
  // The API keeps one service per server; every test starts a new one.
  vi.resetModules();
  const { default: handler } = await import('../netlify/functions/api');
  const read = (path: string) =>
    handler(new Request('https://example.org/api/' + path), { ip: '127.0.0.1' } as Context);
  return { calls, limit, read };
}

it('looks up a stored day while the rate limit is still being checked', async () => {
  const { calls, limit, read } = await database(true);
  const answer = read('fixtures?date=2026-12-26');
  await vi.waitFor(() => expect(calls).toContain('provider_cache'));
  limit.open();
  const response = await answer;
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual([{ id: 'stored' }]);
});

it.each(['fixtures?date=2026-12-26', 'fixtures?date=2026-11-26', 'results?ids=x'])(
  'refuses a visitor over the limit without starting any work: %s',
  async (path) => {
    const { calls, limit, read } = await database(false);
    const answer = read(path);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(calls).not.toContain('acquire_sync_lock');
    expect(calls).not.toContain('fixtures');
    limit.open();
    const response = await answer;
    expect(response.status).toBe(429);
    expect(response.headers.get('netlify-cdn-cache-control')).toBeNull();
    expect(calls).not.toContain('acquire_sync_lock');
    expect(calls).not.toContain('fixtures');
  },
);

it('accepts the dot of St. Gilloise in a match id, also between other results', async () => {
  const { limit, read } = await database(true);
  limit.open();
  const id = 'free-fixture-2026-standard-vs-st.-gilloise';
  expect((await read(`results?ids=${id},free-fixture-2026-genk-vs-gent`)).status).toBe(200);
  expect((await read(`match/${id}/unknown`)).status).toBe(404);
  expect((await read('match/free%20fixture/analysis')).status).toBe(400);
});

it('runs close to the database', () => expect(config.region).toBe('dub'));
