import { describe, expect, it } from 'vitest';
import { proProbability, withProProbabilities, withProSelections } from '../src/analysis/pro';
import type { ModelV2Estimates } from '../server/model-v2/estimates';
import type { MarketsReport } from '../src/analysis/combinations';

const estimate = (probability: number | null) => ({
  probability,
  current: null,
  league: null,
  variant: null,
  missing: [],
  abstainReason: probability === null ? 'short-history' : null,
});
const estimates: ModelV2Estimates = {
  modelHash: 'x',
  generatedAt: '2026-12-20T10:00:00Z',
  markets: ['btts', 'over25', 'over15'],
  fixtures: { f1: { btts: estimate(0.61), over15: estimate(0.74), over25: estimate(null) } },
};

describe('Pro = M2 for BTTS/Over 2.5 and M3 for Over 1.5', () => {
  it('returns percentages only for covered markets with an estimate', () => {
    expect(proProbability(estimates, 'f1', 'btts')).toBeCloseTo(61);
    expect(proProbability(estimates, 'f1', 'over15')).toBeCloseTo(74);
    expect(proProbability(estimates, 'f1', 'over25')).toBeNull();
    expect(proProbability(estimates, 'f1', 'home')).toBeNull();
    expect(proProbability(estimates, 'f2', 'btts')).toBeNull();
    expect(proProbability(null, 'f1', 'btts')).toBeNull();
  });
  it('replaces spotlight probabilities only where Pro has an estimate', () => {
    const p = (key: string, value: number) => ({
      key,
      label: key,
      value,
      confidence: 'Gemiddeld' as const,
      factors: [],
      sampleSize: 20,
    });
    const [m] = withProProbabilities(
      [{ fixture: { id: 'f1' }, probabilities: [p('btts', 50), p('over25', 55), p('home', 40)] }],
      estimates,
    );
    expect(m.probabilities.map((x) => Math.round(x.value!))).toEqual([61, 55, 40]);
  });
  it('adds the Pro probability to combi evidence, keeping Basis figures', () => {
    const report = {
      selections: [
        { fixture: { id: 'f1' }, market: 'over15', model: { weightedProbability: 80 } },
        { fixture: { id: 'f1' }, market: 'over05', model: { weightedProbability: 90 } },
      ],
    } as unknown as MarketsReport;
    const [a, b] = withProSelections(report, estimates).selections;
    expect(a.model!.proProbability).toBeCloseTo(74);
    expect(a.model!.weightedProbability).toBe(80);
    expect(b.model!.proProbability).toBeUndefined();
  });
});
