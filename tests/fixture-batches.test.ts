import { afterEach, expect, it, vi } from 'vitest';
import { Repository } from '../server/repositories/supabase';
import { demoFixtures } from '../src/demo/data';
import { emptyMetrics, type Fixture } from '../src/domain/models';

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const demo = demoFixtures('2026-09-11')[0];
const refs = (externalId: string) =>
  ['first', 'second'].map((provider) => ({ provider, externalId }));
const fixture: Fixture = {
  ...demo,
  refs: refs('game'),
  home: { ...demo.home, refs: refs('home') },
  away: { ...demo.away, refs: refs('away') },
  league: { ...demo.league, refs: refs('league') },
};
const stored: Fixture = {
  ...fixture,
  id: 'canonical-game',
  home: { ...fixture.home, id: 'canonical-home' },
  away: { ...fixture.away, id: 'canonical-away' },
  status: 'finished',
  homeGoals: 2,
  awayGoals: 1,
  statistics: { home: emptyMetrics(), away: emptyMetrics() },
  provenance: { sources: [], fields: { statistics: 'first' }, conflicts: [] },
};
function setup(fail?: string) {
  vi.useFakeTimers();
  const start = Date.now();
  const stages: Record<number, string[]> = {};
  const rows: Record<string, Record<string, unknown>[]> = {};
  const completed: string[] = [];
  vi.stubGlobal('fetch', async (input: RequestInfo | URL, init: RequestInit) => {
    const url = new URL(String(input)),
      table = url.pathname.split('/').pop()!;
    const write = init.method === 'POST';
    const step = (write ? 'write ' : 'read ') + table;
    (stages[Date.now() - start] ??= []).push(step);
    if (write) rows[table] = JSON.parse(String(init.body));
    if (fail === step) return Response.json({ code: '42501', message: 'denied' }, { status: 403 });
    await new Promise((resolve) => setTimeout(resolve, 10));
    completed.push(step);
    if (write) return new Response(null, { status: 201 });
    if (table === 'fixtures') return Response.json([{ id: stored.id, data: stored }]);
    const kind = table.split('_')[0];
    const prefix = url.searchParams.get('provider') === 'eq.first' ? 'canonical-' : 'alternate-';
    return Response.json(
      (kind === 'team' ? ['home', 'away'] : [kind === 'league' ? 'league' : 'game']).map((id) => ({
        ['provider_' + kind + '_id']: id,
        [kind + '_id']: prefix + id,
      })),
    );
  });
  const repo = new Repository('https://test.supabase.co', 'test');
  return { repo, stages, rows, completed };
}

it('bounds concurrent requests and writes fixtures only after resolving all IDs, results and parents', async () => {
  const { repo, stages, rows } = setup();
  const saved = repo.saveFixtures([fixture]);
  await vi.runAllTimersAsync();
  const result = await saved;
  expect(result[0]).toMatchObject({
    id: stored.id,
    status: 'finished',
    homeGoals: 2,
    awayGoals: 1,
    league: { id: 'canonical-league' },
  });
  expect(Object.values(stages).map((s) => s.length)).toEqual([5, 1, 1, 2, 1, 5]);
  expect(stages[20]).toEqual(['read fixtures']);
  expect(stages[30].sort()).toEqual(['write leagues', 'write teams']);
  expect(stages[40]).toEqual(['write fixtures']);
  expect(rows.fixtures[0]).toMatchObject({
    id: stored.id,
    home_team_id: stored.home.id,
    away_team_id: stored.away.id,
    status: 'finished',
  });
  expect(rows.team_match_stats).toHaveLength(2);
  expect(rows.fixture_statistics[0]).toMatchObject({ fixture_id: stored.id, provider: 'first' });
  expect(rows.fixture_provider_ids.map((r) => r.fixture_id)).toEqual([stored.id, stored.id]);
});

it('settles sibling writes before reporting failure and never starts dependent writes', async () => {
  const { repo, rows, completed } = setup('write leagues');
  const failure = repo
    .saveFixtures([fixture])
    .catch((error) => ({ code: error.code, finished: completed.slice() }));
  await vi.runAllTimersAsync();
  expect(await failure).toMatchObject({
    code: 'SUPABASE_AUTH_FAILED',
    finished: expect.arrayContaining(['write teams']),
  });
  expect(rows.fixtures).toBeUndefined();
  expect(rows.fixture_provider_ids).toBeUndefined();
});
