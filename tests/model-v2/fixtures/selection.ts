import type { Fixture, MatchData, Team } from '../../../src/domain/models';
import type { OddsQuote, OddsSnapshot } from '../../../src/domain/spotlight';
import model from '../../../docs/model-v2/m1/model.json';
import { canonicalClubName } from '../../../src/domain/club-names';

const date = '2026-09-12';
const asOf = `${date}T12:00:00.000Z`;
const bookmaker = 'DemoBook';
const clubNames: Record<string, string> = {
  A: 'Arsenal',
  B: 'Chelsea',
  C: 'Liverpool',
  D: 'Everton',
  E: 'Tottenham Hotspur',
  F: 'Manchester City',
  G: 'Aston Villa',
  H: 'Newcastle United',
  I: 'Brighton & Hove Albion',
  J: 'West Ham United',
  K: 'Brentford',
  L: 'Fulham',
  M: 'Crystal Palace',
};

const team = (id: string): Team => ({
  id,
  name: clubNames[id] ?? `Opponent ${id}`,
  shortName: id,
  logo: null,
  color: '#123456',
  refs: [],
});

function fixture(id: string, homeId: string, awayId: string, kickoffHour: number): Fixture {
  const kickoff = `${date}T${String(kickoffHour).padStart(2, '0')}:00:00.000Z`;
  return {
    id,
    refs: [],
    league: { id: 'E0', name: 'Demo League', country: 'England', logo: null, refs: [] },
    home: team(homeId),
    away: team(awayId),
    kickoff,
    venue: null,
    status: 'scheduled',
    homeGoals: null,
    awayGoals: null,
    halfHomeGoals: null,
    halfAwayGoals: null,
    statistics: null,
  };
}

function history(teamId: string, successesInLastFive: number): Fixture[] {
  return Array.from({ length: 20 }, (_, index) => {
    const recent = index >= 15;
    const isSuccess = recent ? index - 15 < successesInLastFive : true;
    const kickoff = new Date(Date.parse(`${date}T00:00:00.000Z`) - (20 - index) * 86400000);
    const teamHome = index % 2 === 0;
    const opponent = team(`${teamId}-opponent-${index}`);
    return {
      id: `${teamId}-history-${String(index + 1).padStart(2, '0')}`,
      refs: [],
      league: { id: 'E0', name: 'Demo League', country: 'England', logo: null, refs: [] },
      home: teamHome ? team(teamId) : opponent,
      away: teamHome ? opponent : team(teamId),
      kickoff: kickoff.toISOString(),
      venue: null,
      status: 'finished',
      homeGoals: teamHome ? 1 : isSuccess ? 1 : 0,
      awayGoals: teamHome ? (isSuccess ? 1 : 0) : 1,
      halfHomeGoals: teamHome ? 1 : isSuccess ? 1 : 0,
      halfAwayGoals: teamHome ? (isSuccess ? 1 : 0) : 1,
      statistics: null,
    };
  });
}

const pairings = [
  { id: 'duel-3-of-5', home: 'A', away: 'B', rate: 3 },
  { id: 'duel-4-of-5', home: 'C', away: 'D', rate: 4 },
  { id: 'duel-third', home: 'E', away: 'F', rate: 4 },
  { id: 'duel-fourth', home: 'G', away: 'H', rate: 4 },
  { id: 'duel-fifth', home: 'I', away: 'J', rate: 4 },
  { id: 'duel-sixth', home: 'K', away: 'L', rate: 4 },
  { id: 'duel-seventh', home: 'M', away: 'D', rate: 4 },
] as const;

export const selectionDemoMatches: MatchData[] = pairings.map((pair, index) => {
  const currentFixture = fixture(pair.id, pair.home, pair.away, 13 + index);
  return {
    fixture: currentFixture,
    homeHistory: history(pair.home, pair.rate),
    awayHistory: history(pair.away, pair.rate),
    h2h: [],
    source: 'demo',
    updatedAt: asOf,
    warnings: [],
  };
});

function quote(fixture: Fixture, decimal: number, observedAt: string): OddsQuote {
  return {
    eventId: fixture.id,
    home: canonicalClubName(fixture.home.name)!,
    away: canonicalClubName(fixture.away.name)!,
    date,
    kickoff: fixture.kickoff,
    market: 'btts',
    bookmaker,
    decimal,
    observedAt,
    updatedAt: observedAt,
  };
}

export const selectionDemoOdds: OddsSnapshot = {
  source: 'synthetic-demo-feed',
  kind: 'feed',
  fetchedAt: asOf,
  message: '',
  quotes: selectionDemoMatches.flatMap(({ fixture: f }, index) => {
    const favorable = quote(f, 3.2, `${date}T11:40:00.000Z`);
    if (index === 0) {
      return [quote(f, 3.2, `${date}T11:50:00.000Z`), quote(f, 1.8, `${date}T11:55:00.000Z`)];
    }
    if (index === 1) {
      return [favorable, quote(f, 2.2, `${date}T11:45:00.000Z`)];
    }
    if (index === 2) return [quote(f, 2.4, `${date}T11:44:59.999Z`)];
    if (index === 3) return [quote(f, 2.4, `${date}T11:45:00.001Z`)];
    if (index === 4) return [quote(f, 2.4, `${date}T12:01:00.000Z`)];
    if (index === 5) return [quote(f, 1.45, `${date}T11:50:00.000Z`)];
    return [quote(f, 1.65, `${date}T11:50:00.000Z`)];
  }),
};

export function createSelectionDemo() {
  const artifact = model.artifact as {
    markets: {
      btts: {
        models: { core: unknown; elo: unknown };
      };
    };
  };
  const features = new Map(
    selectionDemoMatches.map(({ fixture: f }, index) => [f.id, { league: 0.53, gap: index / 10 }]),
  );
  return {
    matches: selectionDemoMatches,
    odds: selectionDemoOdds,
    options: {
      date,
      market: 'btts' as const,
      bookmaker,
      asOf,
      features,
      models: {
        preferred: artifact.markets.btts.models.elo,
        core: artifact.markets.btts.models.core,
      },
      window: 5,
      minimumRate: 80,
      minOdd: 2,
      maxOdd: 4,
      maxLegs: 6,
      limit: 3,
    },
  };
}
