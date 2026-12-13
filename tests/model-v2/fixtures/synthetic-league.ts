import { competitionLeague } from '../../../src/domain/competitions';
import type { Fixture } from '../../../src/domain/models';

// Deterministic pseudo-random league: 10 clubs, double round robin, two seasons.
function random(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}
export const clubs = Array.from({ length: 10 }, (_, i) => `club-${i}`);
export type ResearchRow = {
  id: string;
  date: string;
  season: string;
  kickoff: string;
  home: { id: string };
  away: { id: string };
  status: string;
  homeGoals: number;
  awayGoals: number;
  halfHomeGoals: number;
  halfAwayGoals: number;
  statistics: {
    home: { shots: number; shotsOnTarget: number; redCards: number };
    away: { shots: number; shotsOnTarget: number; redCards: number };
  };
};
export function league(): ResearchRow[] {
  const next = random(7);
  const rows: ResearchRow[] = [];
  for (const [s, season, year] of [
    [0, '2223', 2022],
    [1, '2324', 2023],
  ] as const) {
    let day = 0;
    for (let round = 0; round < 2; round++)
      for (const home of clubs)
        for (const away of clubs) {
          if (home === away || (round === 0) !== home < away) continue;
          const date = new Date(Date.UTC(year, 7, 1) + day++ * 86400000).toISOString().slice(0, 10);
          const goal = () => Math.floor(next() * 4);
          const [hg, ag] = [goal(), goal()];
          rows.push({
            id: `free-fixture-${year}-${home}-vs-${away}`,
            date,
            season,
            kickoff: date,
            home: { id: home },
            away: { id: away },
            status: 'finished',
            homeGoals: hg,
            awayGoals: ag,
            halfHomeGoals: Math.min(hg, 1),
            halfAwayGoals: Math.min(ag, 1),
            statistics: {
              home: { shots: 8 + goal() * 3, shotsOnTarget: 2 + goal() + hg, redCards: 0 },
              away: { shots: 7 + goal() * 3, shotsOnTarget: 2 + goal() + ag, redCards: 0 },
            },
          });
          void s;
        }
  }
  return rows;
}
export const asFixture = (r: ResearchRow, scheduled = false): Fixture =>
  ({
    id: r.id,
    refs: [],
    league: competitionLeague('E0'),
    home: { id: r.home.id, name: r.home.id, shortName: '', logo: null },
    away: { id: r.away.id, name: r.away.id, shortName: '', logo: null },
    kickoff: `${r.date}T15:00:00.000Z`,
    kickoffKnown: true,
    sourceDate: r.date,
    venue: null,
    status: scheduled ? 'scheduled' : 'finished',
    homeGoals: scheduled ? null : r.homeGoals,
    awayGoals: scheduled ? null : r.awayGoals,
    halfHomeGoals: scheduled ? null : r.halfHomeGoals,
    halfAwayGoals: scheduled ? null : r.halfAwayGoals,
    statistics: scheduled
      ? null
      : {
          home: { ...r.statistics.home },
          away: { ...r.statistics.away },
        },
  }) as unknown as Fixture;
