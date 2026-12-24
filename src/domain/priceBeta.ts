export type BetaOutcome = { side: string; odd: number; now: number; close: number };
export type BetaMatch = {
  id: string;
  league: string;
  home: string;
  away: string;
  kickoff: string;
  outcomes: BetaOutcome[];
};
export type PriceBeta = { checkedAt: string; matches: BetaMatch[] };
/** `busy`: a new calculation is running; `data` is the previous one, if any. */
export type PriceBetaResponse = {
  busy: boolean;
  data: PriceBeta | null;
  /** Unibet gives no odds at the moment; `data` may be older. */
  refused?: boolean;
};

/** Expected return of one unit at this price if the closing chance is right. */
export const expectedValue = (o: BetaOutcome) => o.close * o.odd - 1;
/** Best price per match with a positive expectation, within the range the model was tested on. */
export function bestPrices(matches: BetaMatch[], now: number) {
  return matches
    .filter((m) => Date.parse(m.kickoff) > now)
    .flatMap((match) => {
      const best = match.outcomes
        .filter((o) => o.odd >= 1.5 && o.odd <= 4 && expectedValue(o) > 0)
        .sort((a, b) => expectedValue(b) - expectedValue(a))[0];
      return best ? [{ match, outcome: best }] : [];
    })
    .sort((a, b) => expectedValue(b.outcome) - expectedValue(a.outcome));
}
/** The outcome whose chance is expected to change most before kickoff. */
export const largestMove = (m: BetaMatch) =>
  [...m.outcomes].sort((a, b) => Math.abs(b.close - b.now) - Math.abs(a.close - a.now))[0];
