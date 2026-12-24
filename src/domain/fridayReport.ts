/** Target competitions: selections and judgements come from these eight only. */
export const ownLeagues = ['E0', 'SP1', 'I1', 'D1', 'F1', 'B1', 'N1', 'P1'];
export const verdicts = ['ja', 'twijfel', 'nee'] as const;
export type Verdict = (typeof verdicts)[number];
export type GoalMatch = {
  id: string;
  league: string;
  home: string;
  away: string;
  kickoff: string;
  odd: number;
  /** Bookmaker chance without margin. */
  market: number;
  pick: boolean;
  /** In the list for your own judgement. */
  judge: boolean;
  hit: boolean | null;
};
export type PricePick = {
  id: string;
  league: string;
  home: string;
  away: string;
  kickoff: string;
  side: string;
  odd: number;
  p: number;
  hit: boolean | null;
  /** Closing chance times the recorded price, minus one. */
  value: number | null;
};
export type FridayWeek = {
  friday: string;
  goals: GoalMatch[] | null;
  prices: PricePick[] | null;
  /** Same rule, closing price model 2. */
  prices2: PricePick[] | null;
  /** Model 2 with the bet365 prices of the Friday file. */
  bet365: PricePick[] | null;
};
export type Judgements = Record<string, Record<string, { v: Verdict; at: string }>>;

export type Score = { n: number; settled: number; hits: number; expected: number; net: number };
/** One virtual unit per selection; open matches only count towards `n`. */
export function score(rows: { odd: number; hit: boolean | null; chance: number }[]): Score {
  const done = rows.filter((r) => r.hit !== null);
  return {
    n: rows.length,
    settled: done.length,
    hits: done.filter((r) => r.hit).length,
    expected: done.reduce((s, r) => s + r.chance, 0),
    net: done.reduce((s, r) => s + (r.hit ? r.odd - 1 : -1), 0),
  };
}
export const goalScore = (rows: GoalMatch[]) =>
  score(rows.map((r) => ({ odd: r.odd, hit: r.hit, chance: r.market })));
export function verdictScores(weeks: FridayWeek[], judgements: Judgements) {
  const rows = weeks.flatMap((w) =>
    (w.goals ?? []).flatMap((m) => {
      const verdict = judgements[w.friday]?.[m.id]?.v;
      return verdict ? [{ ...m, verdict }] : [];
    }),
  );
  return verdicts.map((v) => ({ v, ...goalScore(rows.filter((r) => r.verdict === v)) }));
}
