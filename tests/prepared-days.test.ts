import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { buildMarkets } from '../src/analysis/combinations';
import { demoFixtures, demoMatch } from '../src/demo/data';
import { competitionLeague } from '../src/domain/competitions';
import type { Fixture, MatchData, Team } from '../src/domain/models';
import { packMarketHistory, unpackMarketHistory } from '../server/market-history';
import { FreeFootballProvider, type SourceReader } from '../server/providers/free-football';
import type { FootballDataProvider } from '../server/providers/provider';
import type { Repository } from '../server/repositories/supabase';
import { FootballService } from '../server/service';

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-14T08:00:00Z'));
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});
const leagues = (['E0', 'SP1', 'B1', 'P1'] as const).map(competitionLeague);
/** Four matches on one day, one per competition, as the free sources return them. */
const day = (sourceDate: string): MatchData[] =>
  demoFixtures(sourceDate).map((f, i) => {
    const data = demoMatch(f.id)!;
    const mapped = (team: Team) => ({ ...team, refs: [{ provider: 'demo', externalId: team.id }] });
    // The demo invents a new history for every day; real matches keep one id.
    const own = (rows: Fixture[]) => rows.map((h) => ({ ...h, id: sourceDate + h.id }));
    return {
      ...data,
      homeHistory: own(data.homeHistory),
      awayHistory: own(data.awayHistory),
      h2h: own(data.h2h),
      fixture: {
        ...f,
        sourceDate,
        home: mapped(f.home),
        away: mapped(f.away),
        league: leagues[i],
        refs: [{ provider: 'demo', externalId: 'ext-' + f.id }],
      },
    };
  });
function setup(stored: Record<string, unknown>, provider: Partial<FootballDataProvider>) {
  const repo = {
    cached: vi.fn(async (key: string) => structuredClone(stored[key] ?? null)),
    cache: vi.fn(async (key: string, data: unknown) => void (stored[key] = data)),
    lock: vi.fn(async (_key: string) => true),
    unlock: vi.fn(),
    log: vi.fn(),
    fixture: vi.fn(async (id: string) => stored['saved:' + id] ?? null),
    saveFixtures: vi.fn(async (rows: unknown[]) => rows),
  };
  const service = new FootballService(
    { name: 'demo', cacheNamespace: 'test', ...provider } as FootballDataProvider,
    repo as unknown as Repository,
  );
  return { service, repo };
}

it('takes a coming match from its stored day instead of reading the season again', async () => {
  const match = day('2026-12-19')[0];
  const { fixture } = match;
  const moved = { ...fixture, kickoff: '2026-12-19T20:00:00Z' };
  const provider = {
    fixture: vi.fn(),
    matchHistory: vi.fn(async () => ({
      homeHistory: match.homeHistory,
      awayHistory: match.awayHistory,
      h2h: match.h2h,
    })),
  };
  const stored: Record<string, unknown> = {
    ['saved:' + fixture.id]: fixture,
    'test:fixtures:2026-12-19': [moved],
  };
  const { service, repo } = setup(stored, provider);
  const data = await service.data(fixture.id);
  // The stored day is the fresher of the two.
  expect(data?.fixture.kickoff).toBe('2026-12-19T20:00:00Z');
  expect(provider.fixture).not.toHaveBeenCalled();
  // The history is kept for the next visitor without a lock of its own.
  expect(repo.lock).not.toHaveBeenCalled();
  expect(Object.keys(stored)).toContain(`test:match-history:v1:${fixture.id}:2026-12-19T20:00:00Z`);
  await service.data(fixture.id);
  expect(provider.matchHistory).toHaveBeenCalledOnce();
});

it.each([
  ['the day is not stored', () => null],
  ['the match left the day', () => []],
  ['the match has started', (f: object) => [{ ...f, kickoff: '2026-12-14T07:00:00Z' }]],
  ['the match is over', (f: object) => [{ ...f, status: 'finished' }]],
])('asks the source when %s', async (_reason, list) => {
  const { fixture } = day('2026-12-19')[0];
  const provider = {
    fixture: vi.fn(async () => fixture),
    leagues: vi.fn(async () => [fixture.league]),
  };
  const { service } = setup(
    { ['saved:' + fixture.id]: fixture, 'test:fixtures:2026-12-19': list(fixture) },
    provider,
  );
  expect(await service.fixture(fixture.id)).toEqual(fixture);
  expect(provider.fixture).toHaveBeenCalledExactlyOnceWith('ext-' + fixture.id, '2026-12-19');
});

const odds = { source: '', kind: 'feed' as const, fetchedAt: '', message: '', quotes: [] };
const dates = Array.from({ length: 8 }, (_, i) => '2026-12-' + (15 + i));
/** One calculation over all days, the way it was done before: per competition, then by time. */
const together = (days: string[]) =>
  leagues.flatMap((league) => days.flatMap(day).filter((m) => m.fixture.league.id === league.id));

it('puts the week together from the prepared days without any calculation', async () => {
  const busy = ['2026-12-19', '2026-12-20', '2026-12-22'];
  const previewRange = vi.fn();
  const { service, repo } = setup(
    Object.fromEntries(
      dates.map((date) =>
        busy.includes(date)
          ? [`test:markets-data:v5:${date}:1`, packMarketHistory(day(date))]
          : ['test:fixtures:' + date, []],
      ),
    ),
    { previewRange },
  );
  const matches = await (service as any).marketMatches(dates[0], 8);
  expect(matches).toEqual(unpackMarketHistory(packMarketHistory(together(busy))));
  for (const window of [5, 10, 20])
    expect(buildMarkets(matches, odds, window, Date.now(), 80).selections).toEqual(
      buildMarkets(
        unpackMarketHistory(packMarketHistory(together(busy))),
        odds,
        window,
        Date.now(),
        80,
      ).selections,
    );
  expect(previewRange).not.toHaveBeenCalled();
  expect(repo.lock).not.toHaveBeenCalled();
});

it('calculates only the span of days that is not prepared', async () => {
  const previewRange = vi.fn(async (from: string, days: number) =>
    dates.slice(dates.indexOf(from), dates.indexOf(from) + days).flatMap(day),
  );
  const stored: Record<string, unknown> = {
    'test:fixtures:2026-12-15': [],
    // A day with coming matches but without a stored history still has to be calculated.
    'test:fixtures:2026-12-17': day('2026-12-17').map((m) => m.fixture),
  };
  for (const date of ['2026-12-16', '2026-12-18', '2026-12-21', '2026-12-22'])
    stored[`test:markets-data:v5:${date}:1`] = packMarketHistory(day(date));
  const { service } = setup(stored, { previewRange });
  const matches = await (service as any).marketMatches(dates[0], 8);
  expect(previewRange).toHaveBeenCalledExactlyOnceWith('2026-12-17', 4);
  expect(matches).toEqual(unpackMarketHistory(packMarketHistory(together(dates.slice(1)))));
});

it('finds a Portuguese match beyond the two weeks that the calendar is read ahead', async () => {
  const read = vi.fn<SourceReader>(async (url) => ({
    fetchedAt: '2026-12-14T08:00:00Z',
    text: url.includes('/scoreboard')
      ? JSON.stringify({
          events: url.includes('dates=20270102')
            ? [
                {
                  competitions: [
                    {
                      date: '2027-01-02T20:30Z',
                      status: { type: { name: 'STATUS_SCHEDULED' } },
                      competitors: [
                        { homeAway: 'home', team: { displayName: 'Braga' } },
                        { homeAway: 'away', team: { displayName: 'FC Porto' } },
                      ],
                    },
                  ],
                },
              ]
            : [],
        })
      : 'Div,Date,Time,HomeTeam,AwayTeam,FTHG,FTAG',
  }));
  const provider = new FreeFootballProvider(2026, read, 'P1');
  const [listed] = await provider.fixtures('2027-01-02');
  const id = listed.refs[0].externalId;
  expect(await provider.fixture(id)).toBeNull();
  expect((await provider.fixture(id, '2027-01-02'))?.id).toBe(listed.id);
  expect(await provider.fixture(id, '2027-01-03')).toBeNull();
});
