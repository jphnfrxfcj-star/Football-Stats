import { expect, it } from 'vitest';
// @ts-expect-error Research scripts are plain JavaScript without type declarations.
import { predictStrength } from '../scripts/m3/strength.mjs';

const target = { date: '2026-02-01', home: 'A', away: 'B' };
const match = { date: '2026-01-01', home: 'A', away: 'C', homeGoals: 0, awayGoals: 2 };

it('decomposes Over 1.5 into exhaustive mutually exclusive scoring routes', () => {
  const result = predictStrength([], target);
  const { homeLambda: h, awayLambda: a, both, homeOnly, awayOnly, probability } = result;
  expect(h).toBe(1.5);
  expect(a).toBe(1.2);
  expect(homeOnly).toBeGreaterThan(awayOnly);
  expect(both).toBeCloseTo((1 - Math.exp(-h)) * (1 - Math.exp(-a)), 12);
  expect(probability).toBeCloseTo(both + homeOnly + awayOnly, 12);
  expect(probability).toBeCloseTo(1 - (1 + h + a) * Math.exp(-h - a), 12);
});

it('ignores future, same-day, unplayed and missing scores while keeping real zeros', () => {
  const result = predictStrength([match], target);
  expect(result.homeLambda).toBeGreaterThan(0);
  expect(result.homeLambda).toBeLessThan(1.5);
  expect(
    predictStrength(
      [
        match,
        { ...match, homeGoals: null },
        { ...match, status: 'postponed' },
        { ...match, date: target.date },
        { ...match, date: '2026-03-01' },
      ],
      { ...target, homeGoals: 99, awayGoals: 2 },
    ),
  ).toEqual(result);
});

it('discounts concessions to strong attacks with identical league scores and venue mix', () => {
  const againstStrong = [
    match,
    { ...match, date: '2026-01-02', home: 'C', away: 'D', homeGoals: 5, awayGoals: 0 },
  ];
  const againstWeak = [match, { ...againstStrong[1], home: 'E' }];
  const raw = { adjustOpponents: false };
  expect(predictStrength(againstStrong, target, raw)).toEqual(
    predictStrength(againstWeak, target, raw),
  );
  const result = predictStrength(againstStrong, target);
  expect(result.awayLambda).toBeLessThan(predictStrength(againstWeak, target).awayLambda);
  expect(predictStrength([...againstStrong].reverse(), target)).toEqual(result);
});

it('weights a recent goal drought more heavily than one a year earlier', () => {
  const old = { ...match, date: '2025-01-01' };
  expect(predictStrength([match], target).homeLambda).toBeLessThan(
    predictStrength([old], target).homeLambda,
  );
});
