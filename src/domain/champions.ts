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
