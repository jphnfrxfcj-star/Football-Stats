import { locale } from '../i18n';

/** Competitions and outcomes of the weekend test, keyed as in Football-Data.co.uk. */
export const leagueNames: Record<string, string> = {
  E0: 'Premier League',
  E1: 'Championship',
  E2: 'League One',
  E3: 'League Two',
  SC0: 'Scottish Premiership',
  D1: 'Bundesliga',
  D2: '2. Bundesliga',
  SP1: 'La Liga',
  SP2: 'La Liga 2',
  I1: 'Serie A',
  I2: 'Serie B',
  F1: 'Ligue 1',
  F2: 'Ligue 2',
  N1: 'Eredivisie',
  B1: 'Jupiler Pro League',
  P1: 'Primeira Liga',
  T1: 'Süper Lig',
  G1: 'Super League',
};
export const sideNames: Record<string, string> = {
  H: 'Thuis wint',
  D: 'Gelijkspel',
  A: 'Uit wint',
  '>0.5': 'Over 0.5 goals',
  '>1.5': 'Over 1.5 goals',
  '>2.5': 'Over 2.5 goals',
  '>3.5': 'Over 3.5 goals',
  '<2.5': 'Under 2.5 goals',
  BTTS: 'Beide teams scoren',
};
const oneDecimal = {
  style: 'percent',
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
} as const;
export const percent = (n: number) => n.toLocaleString(locale(), oneDecimal);
export const signedPercent = (n: number) =>
  n.toLocaleString(locale(), { ...oneDecimal, signDisplay: 'exceptZero' });
export const kickoffTime = (iso: string) =>
  new Date(iso).toLocaleString(locale(), {
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Europe/Brussels',
  });
