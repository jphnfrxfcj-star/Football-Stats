export interface Match {
  id: string;
  date: string;
  season: string;
  home: { id: string };
  away: { id: string };
  status: string;
  homeGoals: number | null;
  awayGoals: number | null;
}

interface Rating {
  rating: number;
  games: number;
}

export interface EloSnapshot {
  home: Rating;
  away: Rating;
  expectedHome: number;
  shortHistory: boolean;
}

// Rebuild one domestic league from its dated results. All matches on a day
// share the same starting ratings, including clubs making their debut.
export function leagueElo(matches: Match[], homeAdvantage = 0) {
  const unique = new Map<string, Match>();
  for (const match of matches) {
    const old = unique.get(match.id);
    if (
      old &&
      (old.date !== match.date ||
        old.season !== match.season ||
        old.home.id !== match.home.id ||
        old.away.id !== match.away.id ||
        old.status !== match.status ||
        old.homeGoals !== match.homeGoals ||
        old.awayGoals !== match.awayGoals)
    )
      throw new Error('Conflicting Elo fixture ' + match.id);
    unique.set(match.id, match);
  }
  const ordered = [...unique.values()].sort(
    (a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id),
  );
  const ratings = new Map<string, Rating>();
  const snapshots = new Map<string, EloSnapshot>();
  let season: string | undefined;
  for (let start = 0; start < ordered.length;) {
    const first = ordered[start];
    if (season !== first.season) {
      season = first.season;
      for (const [club, state] of ratings) {
        ratings.set(club, { ...state, rating: 1500 + 0.75 * (state.rating - 1500) });
      }
    }
    let end = start;
    while (end < ordered.length && ordered[end].date === first.date) {
      const f = ordered[end++];
      for (const team of [f.home, f.away]) {
        if (!ratings.has(team.id)) ratings.set(team.id, { rating: 1500, games: 0 });
      }
      const home = ratings.get(f.home.id)!;
      const away = ratings.get(f.away.id)!;
      const expectedHome = 1 / (1 + 10 ** ((away.rating - home.rating - homeAdvantage) / 400));
      snapshots.set(f.id, {
        home,
        away,
        expectedHome,
        shortHistory: home.games < 20 || away.games < 20,
      });
    }
    for (const f of ordered.slice(start, end)) {
      if (f.status !== 'finished' || f.homeGoals === null || f.awayGoals === null) continue;
      const outcome = f.homeGoals === f.awayGoals ? 0.5 : f.homeGoals > f.awayGoals ? 1 : 0;
      const delta = 20 * (outcome - snapshots.get(f.id)!.expectedHome);
      for (const [id, change] of [
        [f.home.id, delta],
        [f.away.id, -delta],
      ] as const) {
        const { rating, games } = ratings.get(id)!;
        ratings.set(id, { rating: rating + change, games: games + 1 });
      }
    }
    start = end;
  }
  return snapshots;
}
