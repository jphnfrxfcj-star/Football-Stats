export type BetaOutcome = {
  side: string;
  /** Unibet price, or null while Unibet gives none. */
  odd: number | null;
  now: number;
  close: number;
};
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
  /** Unibet gives no odds at the moment; the chances do not depend on them. */
  refused?: boolean;
};

/** A price above this has a positive expectation if the closing chance is right. */
export const fairOdd = (o: BetaOutcome) => 1 / o.close;
/** Expected return of one unit at the Unibet price, or null without a price. */
export const expectedValue = (o: BetaOutcome) => (o.odd === null ? null : o.close * o.odd - 1);
/** Best price per match with a positive expectation, within the range the model was tested on. */
export function bestPrices(matches: BetaMatch[], now: number) {
  return matches
    .filter((m) => Date.parse(m.kickoff) > now)
    .flatMap((match) => {
      const best = match.outcomes
        .flatMap(({ side, odd, close }) => {
          const value = odd === null ? 0 : close * odd - 1;
          return odd !== null && odd >= 1.5 && odd <= 4 && value > 0 ? [{ side, odd, value }] : [];
        })
        .sort((a, b) => b.value - a.value)[0];
      return best ? [{ match, ...best }] : [];
    })
    .sort((a, b) => b.value - a.value);
}
/** The outcome whose chance is expected to change most before kickoff. */
export const largestMove = (m: BetaMatch) =>
  [...m.outcomes].sort((a, b) => Math.abs(b.close - b.now) - Math.abs(a.close - a.now))[0];
