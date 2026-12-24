import { expect, it } from 'vitest';
import check from './fixtures/friday-check2.json';
import season from './fixtures/friday-season.json';
import { parseMatches, replay, sides, type Match } from '../server/friday/model';
import {
  closing2,
  expectedGoals,
  fair,
  marketFeatures,
  replayMarket,
} from '../server/friday/model2';

type Row = {
  lg: string;
  date: string;
  home: string;
  away: string;
  market: (number | null)[];
  prices: Record<string, number>;
  closing: Record<string, [number, number]>;
};
const text = season as Record<string, string>;

it('reproduces the market features and closing chances of the training for unseen weeks', () => {
  const rows = check as unknown as Row[];
  expect(rows.length).toBeGreaterThan(3);
  for (const r of rows) {
    const played = parseMatches(text[r.lg]);
    const m: Match = {
      league: r.lg,
      date: r.date,
      home: r.home,
      away: r.away,
      goals: null,
      stats: [],
      prices: r.prices,
    };
    const market = replayMarket(r.lg, played, r.date);
    marketFeatures(market, m).forEach((v, i) => expect(v).toBeCloseTo(r.market[i] ?? NaN, 4));
    const out = closing2(replay(r.lg, played, r.date), market, m);
    for (const side of sides) {
      const [q, shift] = r.closing[side];
      expect(out[side]!.market).toBeCloseTo(q, 5);
      expect(out[side]!.p).toBeCloseTo(1 / (1 + Math.exp(-(Math.log(q / (1 - q)) + shift))), 3);
    }
  }
});
it('removes the margin and derives goals consistently, and never guesses without prices', () => {
  const chances = fair([1.3, 5.5, 11]);
  expect(chances.reduce((a, b) => a + b)).toBeCloseTo(1, 6);
  expect(chances[0]).toBeGreaterThan(1 / 1.3 / (1 / 1.3 + 1 / 5.5 + 1 / 11));
  expect(fair([1.3, undefined, 11]).every(Number.isNaN)).toBe(true);
  const [h, a] = expectedGoals(0, 0.5).map(Math.exp);
  expect(h).toBeCloseTo(a, 4);
  expect(h + a).toBeCloseTo(2.674, 2);
});
