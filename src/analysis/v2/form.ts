import type { EloSnapshot, Match } from './elo';

interface Performance {
  date: string;
  home: boolean;
  scored: number;
  conceded: number;
  residual: number;
}

export function teamForm(
  history: Performance[],
  date: string,
  home: boolean,
  prior: { scored: number; conceded: number } | null,
) {
  const recent = history
    .filter((row) => row.date < date)
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 20);
  let total = 0,
    weighted = 0,
    plain = 0;
  for (const row of recent) {
    const age = (Date.parse(date) - Date.parse(row.date)) / 86400000;
    const weight = 2 ** (-age / 60);
    total += weight;
    weighted += weight * row.residual;
    plain += row.residual;
  }
  const venue = recent.filter((row) => row.home === home);
  const rate = (key: 'scored' | 'conceded') =>
    prior === null
      ? null
      : (venue.reduce((sum, row) => sum + row[key], 0) + 5 * prior[key]) / (venue.length + 5);
  return {
    n: recent.length,
    venueN: venue.length,
    form: total ? weighted / total : null,
    flat: recent.length ? plain / recent.length : null,
    attack: rate('scored'),
    conceded: rate('conceded'),
  };
}

export function leagueForm(days: Iterable<Match[]>, elo: ReadonlyMap<string, EloSnapshot>) {
  const histories = new Map<string, Performance[]>();
  const snapshots = new Map<
    string,
    { home: ReturnType<typeof teamForm>; away: ReturnType<typeof teamForm> }
  >();
  let games = 0,
    homeGoals = 0,
    awayGoals = 0;
  for (const day of days) {
    const prior = games ? { scored: homeGoals / games, conceded: awayGoals / games } : null;
    for (const f of day) {
      snapshots.set(f.id, {
        home: teamForm(histories.get(f.home.id) ?? [], f.date, true, prior),
        away: teamForm(
          histories.get(f.away.id) ?? [],
          f.date,
          false,
          prior && { scored: prior.conceded, conceded: prior.scored },
        ),
      });
    }
    for (const f of day) {
      if (f.status !== 'finished' || f.homeGoals === null || f.awayGoals === null) continue;
      const snapshot = elo.get(f.id);
      if (!snapshot) throw new Error('Missing pre-match Elo for ' + f.id);
      const points = f.homeGoals === f.awayGoals ? 0.5 : f.homeGoals > f.awayGoals ? 1 : 0;
      const residual = points - snapshot.expectedHome;
      const record = (id: string, home: boolean, scored: number, conceded: number) => {
        const rows = histories.get(id) ?? [];
        rows.push({ date: f.date, home, scored, conceded, residual: home ? residual : -residual });
        if (rows.length > 20) rows.shift();
        histories.set(id, rows);
      };
      record(f.home.id, true, f.homeGoals, f.awayGoals);
      record(f.away.id, false, f.awayGoals, f.homeGoals);
      games++;
      homeGoals += f.homeGoals;
      awayGoals += f.awayGoals;
    }
  }
  return snapshots;
}
