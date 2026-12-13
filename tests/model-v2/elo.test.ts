import { describe, expect, it } from 'vitest';
import { leagueElo, type Match } from '../../src/analysis/v2/elo';

function match(
  id: string,
  date: string,
  home: string,
  away: string,
  homeGoals: number | null,
  awayGoals: number | null,
  season = '2025',
): Match {
  return {
    id,
    date,
    season,
    home: { id: home },
    away: { id: away },
    status: homeGoals === null ? 'scheduled' : 'finished',
    homeGoals,
    awayGoals,
  };
}

describe('E1 · leagueElo', () => {
  it('gives equal teams without home advantage an expectation of 0.5', () => {
    const snapshot = leagueElo([match('a', '2025-08-01', 'A', 'B', 1, 0)]).get('a')!;
    expect(snapshot.expectedHome).toBe(0.5);
    expect(snapshot.home.rating).toBe(1500);
    expect(snapshot.away.rating).toBe(1500);
  });

  it('moves a home win at E=0.5 by +10 and -10', () => {
    const ratings = leagueElo([
      match('a', '2025-08-01', 'A', 'B', 2, 0),
      match('b', '2025-08-08', 'A', 'B', null, null),
    ]).get('b')!;
    expect(ratings.home.rating).toBeCloseTo(1510, 10);
    expect(ratings.away.rating).toBeCloseTo(1490, 10);
  });

  it('leaves equal teams unchanged after a draw', () => {
    const next = leagueElo([
      match('a', '2025-08-01', 'A', 'B', 1, 1),
      match('b', '2025-08-08', 'B', 'A', null, null),
    ]).get('b')!;
    expect(next.home.rating).toBe(1500);
    expect(next.away.rating).toBe(1500);
  });

  it('applies the home advantage only to the expectation', () => {
    const snapshot = leagueElo([match('a', '2025-08-01', 'A', 'B', 1, 0)], 60).get('a')!;
    expect(snapshot.expectedHome).toBeCloseTo(1 / (1 + 10 ** (-60 / 400)), 12);
  });

  it('starts a promoted club at 1500 with a short-history flag', () => {
    const history = Array.from({ length: 20 }, (_, i) =>
      match(`h${i}`, `2025-08-${String(i + 1).padStart(2, '0')}`, 'A', 'B', 1, 1),
    );
    const snapshots = leagueElo([
      ...history,
      match('x', '2025-09-01', 'A', 'B', null, null),
      match('p', '2025-09-08', 'A', 'New', null, null),
    ]);
    expect(snapshots.get('x')!.shortHistory).toBe(false);
    const promoted = snapshots.get('p')!;
    expect(promoted.away).toEqual({ rating: 1500, games: 0 });
    expect(promoted.shortHistory).toBe(true);
  });

  it('pulls ratings 25% towards 1500 at a season change', () => {
    const next = leagueElo([
      match('a', '2025-05-01', 'A', 'B', 3, 0, '2024'),
      match('b', '2025-08-15', 'A', 'B', null, null, '2025'),
    ]).get('b')!;
    expect(next.home.rating).toBeCloseTo(1507.5, 10);
    expect(next.away.rating).toBeCloseTo(1492.5, 10);
  });

  it('gives all matches on one day the same starting ratings', () => {
    const snapshots = leagueElo([
      match('a', '2025-08-01', 'A', 'B', 3, 0),
      match('b', '2025-08-01', 'A', 'C', null, null),
    ]);
    expect(snapshots.get('b')!.home.rating).toBe(1500);
  });

  it('does not update twice when the same result is imported again', () => {
    const once = leagueElo([
      match('a', '2025-08-01', 'A', 'B', 2, 0),
      match('b', '2025-08-08', 'A', 'B', null, null),
    ]);
    const twice = leagueElo([
      match('a', '2025-08-01', 'A', 'B', 2, 0),
      match('a', '2025-08-01', 'A', 'B', 2, 0),
      match('b', '2025-08-08', 'A', 'B', null, null),
    ]);
    expect(twice.get('b')).toEqual(once.get('b'));
  });

  it('rejects a conflicting duplicate instead of choosing silently', () => {
    expect(() =>
      leagueElo([
        match('a', '2025-08-01', 'A', 'B', 2, 0),
        match('a', '2025-08-01', 'A', 'B', 0, 2),
      ]),
    ).toThrow('Conflicting Elo fixture a');
  });

  it('keeps the pre-match snapshot when the own result changes', () => {
    const before = leagueElo([
      match('z', '2025-07-25', 'A', 'C', 1, 0),
      match('a', '2025-08-01', 'A', 'B', 2, 0),
    ]).get('a')!;
    const corrected = leagueElo([
      match('z', '2025-07-25', 'A', 'C', 1, 0),
      match('a', '2025-08-01', 'A', 'B', 0, 3),
    ]).get('a')!;
    expect(corrected).toEqual(before);
  });

  it('ignores unfinished matches and is independent of input order', () => {
    const rows = [
      match('a', '2025-08-01', 'A', 'B', 2, 1),
      match('u', '2025-08-04', 'A', 'B', null, null),
      match('b', '2025-08-08', 'B', 'A', 0, 0),
      match('c', '2025-08-15', 'A', 'B', null, null),
    ];
    const forward = leagueElo(rows);
    const reversed = leagueElo([...rows].reverse());
    expect(reversed.get('c')).toEqual(forward.get('c'));
    expect(forward.get('c')!.home.games).toBe(2);
  });
});
