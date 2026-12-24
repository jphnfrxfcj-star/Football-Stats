/** Markets that can be settled from the final score. */
export const betSides = ['H', 'D', 'A', '>0.5', '>1.5', '>2.5', '>3.5', '<2.5', 'BTTS'] as const;
export type BetSide = (typeof betSides)[number];
export type BetLeg = {
  league: string;
  home: string;
  away: string;
  kickoff: string;
  side: BetSide;
  odd: number;
};
export type SettledLeg = BetLeg & {
  hit?: boolean;
  /** Chance without margin just before kickoff; absent when no source has that price. */
  close?: number;
};
export type Bet = {
  id: string;
  /** Moment of noting, before the first kickoff. */
  at: string;
  stake: number | null;
  legs: SettledLeg[];
};
export const maxLegs = 12;
export const matchKey = (leg: Pick<BetLeg, 'league' | 'home' | 'away' | 'kickoff'>) =>
  [leg.league, leg.kickoff.slice(0, 10), leg.home, leg.away].join('|');

export function won(side: BetSide, [home, away]: [number, number]): boolean {
  const total = home + away;
  if (side === 'H') return home > away;
  if (side === 'D') return home === away;
  if (side === 'A') return home < away;
  if (side === 'BTTS') return home > 0 && away > 0;
  return side[0] === '>' ? total > Number(side.slice(1)) : total < Number(side.slice(1));
}
export const totalOdd = (legs: Pick<BetLeg, 'odd'>[]) => legs.reduce((n, l) => n * l.odd, 1);
/** One lost leg decides a combination; it only wins when every leg is known. */
export function betResult({ legs }: Pick<Bet, 'legs'>): 'open' | 'won' | 'lost' {
  if (legs.some((l) => l.hit === false)) return 'lost';
  return legs.every((l) => l.hit) ? 'won' : 'open';
}
/** Own price against the closing price: above zero is a better price than at kickoff. */
export const legValue = (leg: SettledLeg) =>
  leg.close === undefined ? null : leg.close * leg.odd - 1;

const average = (values: number[]) =>
  values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;
export type MarketScore = { side: BetSide; n: number; hits: number; value: number | null };
/** Every leg counts once, also when the combination around it lost. */
export function marketScores(bets: Bet[]): MarketScore[] {
  const legs = bets.flatMap((b) => b.legs).filter((l) => l.hit !== undefined);
  return betSides.flatMap((side) => {
    const rows = legs.filter((l) => l.side === side);
    if (!rows.length) return [];
    return [
      {
        side,
        n: rows.length,
        hits: rows.filter((l) => l.hit).length,
        value: average(rows.map(legValue).filter((v) => v !== null)),
      },
    ];
  });
}
/** Net result of the settled bets with a stake. */
export function stakeResult(bets: Bet[]) {
  const rows = bets.filter((b) => b.stake !== null && betResult(b) !== 'open');
  return {
    n: rows.length,
    staked: rows.reduce((s, b) => s + b.stake!, 0),
    net: rows.reduce(
      (s, b) => s + b.stake! * (betResult(b) === 'won' ? totalOdd(b.legs) - 1 : -1),
      0,
    ),
  };
}
