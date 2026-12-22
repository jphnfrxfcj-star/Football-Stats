import { expect, it } from 'vitest';
import check from './fixtures/friday-check.json';
import season from './fixtures/friday-season.json';
import {
  closing,
  features,
  last20,
  parseMatches,
  replay,
  sides,
  type Match,
} from '../server/friday/model';

type Row = {
  lg: string;
  date: string;
  home: string;
  away: string;
  over15: number;
  features: (number | null)[];
  prices: Record<string, number | null>;
  closing: Record<string, [number, number]>;
};
const rows = check as unknown as Row[];
const text = season as Record<string, string>;

it('reproduces the trained features and both models for unseen weeks', () => {
  expect(rows.length).toBeGreaterThan(3);
  for (const r of rows) {
    const league = replay(r.lg, parseMatches(text[r.lg]), r.date);
    const m: Match = {
      league: r.lg,
      date: r.date,
      home: r.home,
      away: r.away,
      goals: null,
      stats: [],
      prices: Object.fromEntries(
        Object.entries(r.prices).filter((e): e is [string, number] => e[1] !== null),
      ),
    };
    features(league, m).forEach((v, i) => expect(v).toBeCloseTo(r.features[i]!, 4));
    expect(last20(league, m)).toBeCloseTo(r.over15, 5);
    const c = closing(league, m);
    for (const side of sides) {
      const [q, shift] = r.closing[side];
      expect(c[side]!.market).toBeCloseTo(q, 4);
      expect(c[side]!.p).toBeCloseTo(1 / (1 + Math.exp(-(Math.log(q / (1 - q)) + shift))), 3);
    }
  }
});
