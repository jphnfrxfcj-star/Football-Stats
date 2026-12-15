import { expect, it, vi } from 'vitest';
import { normalizeChampions, fetchChampions } from '../server/providers/champions';

function fixture(id: number) {
  const club = (n: number) => ({ id: n + 1, name: 'Club ' + n });
  return {
    id,
    season: { startDate: '2025-07-01' },
    competition: { code: 'CL' },
    stage: 'LEAGUE_STAGE',
    utcDate: '2025-09-16T22:30:00Z',
    homeTeam: club(id % 36),
    awayTeam: club((id + 1 + Math.floor((id - 1) / 36)) % 36),
    status: 'TIMED',
    score: { duration: 'REGULAR', fullTime: { home: null, away: null } },
  };
}
const league = Array.from({ length: 144 }, (_, i) => fixture(i + 1));
it('reads one authorised season and filters qualifying rounds and unassigned teams', async () => {
  const matches = [
    ...league,
    { ...fixture(145), stage: 'PLAYOFFS', utcDate: '2025-08-03T16:30:00Z' },
    { ...fixture(146), stage: 'FINAL', homeTeam: { id: null, name: null } },
  ];
  const fetch = vi.fn().mockResolvedValue(Response.json({ matches }));
  vi.stubGlobal('fetch', fetch);
  try {
    const rows = await fetchChampions(2025, 'test-key');
    expect(fetch).toHaveBeenCalledWith(
      'https://api.football-data.org/v4/competitions/CL/matches?season=2025',
      expect.objectContaining({ headers: { 'X-Auth-Token': 'test-key' } }),
    );
    expect(rows).toHaveLength(144);
    expect(rows[0]).toMatchObject({ date: '2025-09-17', score: null, status: 'scheduled' });
  } finally {
    vi.unstubAllGlobals();
  }
});
it('keeps new ties and separates 90 minutes, extra time and penalties', () => {
  const final = {
    ...fixture(1),
    id: 145,
    stage: 'FINAL',
    utcDate: '2026-05-30T16:00:00Z',
    status: 'FINISHED',
    score: {
      duration: 'PENALTY_SHOOTOUT',
      regularTime: { home: 1, away: 1 },
      extraTime: { home: 1, away: 1 },
      penalties: { home: 4, away: 3 },
      fullTime: { home: 6, away: 5 },
    },
  };
  const rows = normalizeChampions({ matches: [...league, final] }, 2025);
  expect(rows).toHaveLength(145);
  expect(rows.at(-1)).toMatchObject({
    id: '145',
    phase: 'final',
    score: [1, 1],
    extraTime: [2, 2],
    penalties: [4, 3],
  });
});
it('preserves match identity after postponement and keeps unknown times unknown', () => {
  const moved = { ...league[0], status: 'POSTPONED', utcDate: '2025-10-12T00:00:00Z' };
  expect(normalizeChampions({ matches: [moved, ...league.slice(1)] }, 2025).at(-1)).toMatchObject({
    id: '1',
    date: '2025-10-12',
    kickoff: null,
    status: 'postponed',
  });
});
it('rejects wrong competitions, incomplete league schedules and duplicate IDs', () => {
  for (const matches of [
    league.slice(1),
    [...league, league[0]],
    [{ ...league[0], competition: { code: 'PL' } }, ...league.slice(1)],
  ])
    expect(() => normalizeChampions({ matches }, 2025)).toThrow();
});
