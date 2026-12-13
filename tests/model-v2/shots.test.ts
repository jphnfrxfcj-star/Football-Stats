import { describe, expect, it } from 'vitest';
import type { Match } from '../../src/analysis/v2/elo';
import { hasRedCard, leagueShots, teamShots, type ShotsMatch } from '../../src/analysis/v2/shots';

const before = '2026-10-20T12:00:00.000Z';

function match(
  day: number,
  home: string,
  away: string,
  homeStats?: { shots?: number | null; shotsOnTarget?: number | null; redCards?: number | null },
  awayStats?: { shots?: number | null; shotsOnTarget?: number | null; redCards?: number | null },
): ShotsMatch {
  const base: Match = {
    id: `m-${day}-${home}-${away}`,
    date: `2026-10-${String(day).padStart(2, '0')}T18:00:00.000Z`,
    season: '2026',
    home: { id: home },
    away: { id: away },
    status: 'finished',
    homeGoals: 1,
    awayGoals: 0,
  };
  return {
    ...base,
    statistics:
      homeStats === undefined && awayStats === undefined
        ? null
        : { home: homeStats ?? {}, away: awayStats ?? {} },
  };
}

const complete = (
  day: number,
  homeShots: number,
  awayShots: number,
  homeSot = homeShots,
  awaySot = awayShots,
) =>
  match(
    day,
    'team',
    'opponent',
    { shots: homeShots, shotsOnTarget: homeSot, redCards: 0 },
    { shots: awayShots, shotsOnTarget: awaySot, redCards: 0 },
  );

describe('teamShots', () => {
  it('uses the last ten matches and accepts seven reported values, including zero', () => {
    const history = [
      complete(1, 99, 99),
      complete(2, 99, 99),
      complete(3, 99, 99),
      match(4, 'team', 'opponent'),
      match(5, 'team', 'opponent'),
      match(6, 'team', 'opponent'),
      complete(7, 8, 2, 0, 1),
      complete(8, 10, 4, 2, 2),
      complete(9, 12, 6, 4, 3),
      complete(10, 14, 8, 6, 4),
      complete(11, 16, 10, 8, 5),
      complete(12, 18, 12, 10, 6),
      complete(13, 20, 14, 12, 7),
    ];

    expect(teamShots(history, 'team', before)).toEqual({
      n: 10,
      shotsOnTargetFor: { mean: 6, n: 7, coverage: 0.7 },
      shotsOnTargetAgainst: { mean: 4, n: 7, coverage: 0.7 },
      shotsFor: { mean: 14, n: 7, coverage: 0.7 },
      shotsAgainst: { mean: 8, n: 7, coverage: 0.7 },
    });
  });

  it('returns null means below the 7 of 10 threshold while reporting coverage', () => {
    const history = Array.from({ length: 10 }, (_, index) =>
      index < 4 ? match(index + 1, 'team', 'opponent') : complete(index + 1, 8, 4, 2, 1),
    );

    expect(teamShots(history, 'team', before)).toMatchObject({
      n: 10,
      shotsOnTargetFor: {
        mean: null,
        n: 6,
        coverage: 0.6,
      },
    });
  });

  it('maps home and away reports to the requested team when it plays away', () => {
    const history = Array.from({ length: 10 }, (_, index) =>
      match(
        index + 1,
        'opponent',
        'team',
        { shots: 8, shotsOnTarget: 3 },
        { shots: 12, shotsOnTarget: 5 },
      ),
    );

    expect(teamShots(history, 'team', before)).toMatchObject({
      shotsOnTargetFor: { mean: 5, n: 10, coverage: 1 },
      shotsOnTargetAgainst: { mean: 3, n: 10, coverage: 1 },
      shotsFor: { mean: 12, n: 10, coverage: 1 },
      shotsAgainst: { mean: 8, n: 10, coverage: 1 },
    });
  });

  it('keeps absent statistics missing and excludes same-day and future fixtures', () => {
    const history = [
      ...Array.from({ length: 7 }, (_, index) => complete(index + 1, 10, 4, 3, 1)),
      match(8, 'team', 'opponent'),
      { ...complete(20, 100, 100), date: '2026-10-20T09:00:00.000Z' },
      { ...complete(21, 100, 100), date: '2026-10-21T18:00:00.000Z' },
    ];

    expect(teamShots(history, 'team', before)).toMatchObject({
      n: 8,
      shotsOnTargetFor: { mean: 3, n: 7, coverage: 0.7 },
      shotsOnTargetAgainst: { mean: 1, n: 7, coverage: 0.7 },
    });
  });

  it('does not backfill red-card exclusions from older matches', () => {
    const history = [
      complete(1, 30, 20, 15, 10),
      ...Array.from({ length: 10 }, (_, index) =>
        match(
          index + 2,
          'team',
          'opponent',
          { shots: 10, shotsOnTarget: 4, redCards: index === 0 ? 1 : 0 },
          { shots: 6, shotsOnTarget: 2, redCards: 0 },
        ),
      ),
    ];

    expect(teamShots(history, 'team', before, true)).toEqual({
      n: 10,
      shotsOnTargetFor: { mean: 4, n: 9, coverage: 0.9 },
      shotsOnTargetAgainst: { mean: 2, n: 9, coverage: 0.9 },
      shotsFor: { mean: 10, n: 9, coverage: 0.9 },
      shotsAgainst: { mean: 6, n: 9, coverage: 0.9 },
    });
  });
});

describe('hasRedCard', () => {
  it('distinguishes known red-card status from unavailable statistics', () => {
    expect(hasRedCard(complete(1, 4, 3))).toBe(false);
    expect(hasRedCard(match(2, 'team', 'opponent', { redCards: 0 }, { redCards: 1 }))).toBe(true);
    expect(hasRedCard(match(3, 'team', 'opponent'))).toBeNull();
    expect(
      hasRedCard(match(4, 'team', 'opponent', { redCards: null }, { redCards: 0 })),
    ).toBeNull();
  });
});

describe('leagueShots', () => {
  it('gives two same-day fixtures the same prior history snapshot', () => {
    const first = complete(1, 8, 4, 3, 1);
    const sameDay = {
      ...complete(1, 10, 6, 4, 2),
      id: 'same-day-second',
      away: { id: 'third' },
    };
    const nextDay = {
      ...complete(2, 12, 8, 5, 3),
      id: 'next-day',
      away: { id: 'fourth' },
    };
    const snapshots = leagueShots([[first, sameDay], [nextDay]]);

    expect(snapshots.get(first.id)?.home.n).toBe(0);
    expect(snapshots.get(sameDay.id)?.home.n).toBe(0);
    expect(snapshots.get(nextDay.id)?.home.n).toBe(2);
  });

  it('returns an empty feature set for a completely empty source', () => {
    expect(teamShots([], 'team', before)).toEqual({
      n: 0,
      shotsOnTargetFor: { mean: null, n: 0, coverage: 0 },
      shotsOnTargetAgainst: { mean: null, n: 0, coverage: 0 },
      shotsFor: { mean: null, n: 0, coverage: 0 },
      shotsAgainst: { mean: null, n: 0, coverage: 0 },
    });
  });
});
