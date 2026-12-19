export type ChampionsMatch = {
  id: string;
  home: string;
  away: string;
  homeId: string;
  awayId: string;
  date: string;
  kickoff: string | null;
  phase: string;
  leg: number | null;
  status: 'scheduled' | 'finished' | 'postponed' | 'live' | 'cancelled';
  score: [number, number] | null;
  extraTime: [number, number] | null;
  penalties: [number, number] | null;
};
export type ChampionsDay = {
  status: 'disabled' | 'unavailable' | 'stale' | 'ready';
  observedAt: string | null;
  matches: ChampionsMatch[];
};
export type ChampionsPrices = {
  home: number | null;
  draw: number | null;
  away: number | null;
  observedAt: string;
};
export type HistoryMatch = {
  date: string;
  home: string;
  away: string;
  homeId: string | null;
  awayId: string | null;
  score: [number, number];
};
export type ChampionsReport = {
  home: HistoryMatch[];
  away: HistoryMatch[];
  meetings: HistoryMatch[];
  since: string;
  season: number;
};
