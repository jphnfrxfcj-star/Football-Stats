/** How many days of odds are stored for later training. */
export type DailyOdds = {
  days: number;
  last: { recordedAt: string; matches: number } | null;
};
