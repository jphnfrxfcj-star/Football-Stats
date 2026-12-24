import { afterEach, expect, it, vi } from 'vitest';
import { FreeFootballProvider, downloadSource } from '../server/providers/free-football';
import { Repository } from '../server/repositories/supabase';

afterEach(() => vi.unstubAllGlobals());

const later = () => new Date(Date.now() + 60000).toISOString();
/** The database: answers one row for `eq`, and every stored row for `in`. */
function database(stored: Record<string, unknown>) {
  const queries: URL[] = [];
  vi.stubGlobal('fetch', async (input: Request | string) => {
    const url = new URL(input instanceof Request ? input.url : input);
    queries.push(url);
    const filter = url.searchParams.get('cache_key')!;
    const keys = filter.startsWith('eq.')
      ? [filter.slice(3)]
      : filter
          .slice(4, -1)
          .split(',')
          .map((key) => key.replace(/^"|"$/g, ''));
    const rows = keys
      .filter((key) => key in stored)
      .map((key) => ({ cache_key: key, data: stored[key], expires_at: later() }));
    return Response.json(filter.startsWith('eq.') ? (rows[0] ?? null) : rows);
  });
  return { queries, repo: new Repository('https://example.supabase.co', 'test') };
}

it('reads copies that are asked for together with one query', async () => {
  const { queries, repo } = database({ a: [1], b: { v: 2 } });
  // The third continues a moment later in the same turn, like a nested calculation does.
  const nested = async () => {
    await Promise.resolve();
    return repo.cached('missing');
  };
  expect(await Promise.all([repo.cached('a'), repo.cached('b'), nested()])).toEqual([
    [1],
    { v: 2 },
    null,
  ]);
  expect(queries).toHaveLength(1);
  expect(queries[0].searchParams.get('cache_key')).toBe('in.(a,b,missing)');
  expect(queries[0].searchParams.get('expires_at')).toMatch(/^gt\./);
  // What was found is remembered, what was missing is asked for again.
  await Promise.all([repo.cached('a'), repo.cached('b')]);
  expect(queries).toHaveLength(1);
  expect(await repo.cached('missing')).toBeNull();
  expect(queries[1].searchParams.get('cache_key')).toBe('eq.missing');
});

it('keeps tables apart and never hands out the same object twice', async () => {
  const { queries, repo } = database({ a: { v: 1 } });
  const [first, second, other] = await Promise.all([
    repo.cached<{ v: number }>('a'),
    repo.cached<{ v: number }>('a'),
    repo.cached<{ v: number }>('a', 'analysis_results'),
  ]);
  first!.v = 9;
  expect([second, other]).toEqual([{ v: 1 }, { v: 1 }]);
  expect(queries.map((url) => url.pathname.split('/').at(-1)).sort()).toEqual([
    'analysis_results',
    'provider_cache',
    'provider_cache',
  ]);
});

it('splits a long list, so the address of a query stays below the limit', async () => {
  const keys = Array.from(
    { length: 60 },
    (_, i) =>
      `free-football:source:v1:https://site.web.api.espn.com/apis/site/v2/sports/soccer/bel.1/scoreboard?dates=202612${i + 10}&limit=100`,
  );
  const { queries, repo } = database(Object.fromEntries(keys.map((key) => [key, key.length])));
  expect(await Promise.all(keys.map((key) => repo.cached(key)))).toEqual(
    keys.map((key) => key.length),
  );
  expect(queries).toHaveLength(2);
  for (const url of queries) expect(url.href.length).toBeLessThan(8000);
});

it('passes a failed query on to everyone who waited for it and then starts afresh', async () => {
  const { repo } = database({ a: 1, b: 2 });
  const working = fetch;
  vi.stubGlobal('fetch', async () =>
    Response.json({ code: '42501', message: 'x' }, { status: 403 }),
  );
  const broken = new Repository('https://example.supabase.co', 'test');
  const results = await Promise.allSettled([broken.cached('a'), broken.cached('b')]);
  expect(results.map((r) => r.status)).toEqual(['rejected', 'rejected']);
  vi.stubGlobal('fetch', working);
  expect(await Promise.all([repo.cached('a'), repo.cached('b')])).toEqual([1, 2]);
});

it('downloads at most eight files at a time, also after a failure', async () => {
  let now = 0;
  let most = 0;
  vi.stubGlobal('fetch', async (url: string) => {
    most = Math.max(most, ++now);
    await new Promise((resolve) => setTimeout(resolve, 2));
    now--;
    return new Response('x', { status: url.endsWith('3') ? 500 : 200 });
  });
  const results = await Promise.allSettled(
    Array.from({ length: 30 }, (_, i) => downloadSource('https://example.org/' + i)),
  );
  expect(most).toBe(8);
  expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(27);
});

it('waits for the second kickoff source only when coming matches are asked for', async () => {
  const header = 'Div,Date,Time,HomeTeam,AwayTeam,FTHG,FTAG';
  const read = async (url: string) => ({
    fetchedAt: '2026-12-20T19:00:00Z',
    text: url.includes('openfootball')
      ? JSON.stringify({
          matches: [{ date: '2027-01-02', team1: 'Arsenal FC', team2: 'Chelsea FC' }],
        })
      : url.includes('/2526/')
        ? `${header}\nE0,21/08/2025,20:00,Arsenal,Chelsea,3,1`
        : header,
  });
  const org = vi.fn(async () => []);
  const provider = new FreeFootballProvider(2026, read, 'E0', org);
  const history = await provider.matchHistory('arsenal', 'chelsea', '2026-12-26T00:00:00Z');
  expect(history.h2h).toHaveLength(1);
  expect(org).not.toHaveBeenCalled();
  expect(await provider.fixture('2026-arsenal-vs-chelsea')).not.toBeNull();
  expect(org).toHaveBeenCalledExactlyOnceWith('E0');
  // The complete season is then shared with the next history.
  await provider.matchHistory('arsenal', 'chelsea', '2026-12-26T00:00:00Z');
  expect(org).toHaveBeenCalledOnce();
});
