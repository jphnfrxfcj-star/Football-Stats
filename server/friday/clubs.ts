/**
 * Unibet names per competition, mapped to the exact Football-Data.co.uk names.
 * Reviewed names only. An unknown name is skipped and listed in the registration.
 * The names of D2, SP2, F2, T1 and part of G1/P1 were not in the feed when this was
 * written (winter break); check `unmapped` in the first registrations.
 */
export const feeds: Record<string, { path: string; group: number }> = {
  E0: { path: 'england/premier_league', group: 1000094985 },
  E1: { path: 'england/the_championship', group: 1000094981 },
  E2: { path: 'england/league_one', group: 1000094982 },
  E3: { path: 'england/league_two', group: 1000094987 },
  SC0: { path: 'scotland/scottish_premiership', group: 1000095047 },
  D1: { path: 'germany/bundesliga', group: 1000094994 },
  D2: { path: 'germany/2__bundesliga', group: 1000094993 },
  SP1: { path: 'spain/la_liga', group: 1000095049 },
  SP2: { path: 'spain/la_liga_2', group: 1000094708 },
  I1: { path: 'italy/serie_a', group: 1000095001 },
  I2: { path: 'italy/serie_b', group: 1000095002 },
  F1: { path: 'france/ligue_1', group: 1000094991 },
  F2: { path: 'france/ligue_2', group: 1000094568 },
  N1: { path: 'netherlands/eredivisie', group: 1000094980 },
  B1: { path: 'belgium/jupiler_pro_league', group: 1000094965 },
  P1: { path: 'portugal/primeira_liga', group: 1000095042 },
  T1: { path: 'turkey/super_lig', group: 1000095062 },
  G1: { path: 'greece/super_league', group: 1000094996 },
};

export { clubLabel, clubName, clubNames } from '../../src/domain/weekend-clubs';
