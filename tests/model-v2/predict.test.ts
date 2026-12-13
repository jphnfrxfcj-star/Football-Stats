import { describe, expect, it } from 'vitest';
import fixture from './fixtures/predict.json';
import { predict, predictWithFallback, type PredictionModel } from '../../src/analysis/v2/predict';

const models = fixture as {
  logisticZero: PredictionModel;
  logisticPositiveExtreme: PredictionModel;
  logisticNegativeExtreme: PredictionModel;
  logisticZeroVariance: PredictionModel;
  logisticMissingFeature: PredictionModel;
  logisticCore: PredictionModel;
  poisson: PredictionModel;
  poissonRow: Record<string, unknown>;
  missingRow: Record<string, unknown>;
  zeroVarianceRow: Record<string, unknown>;
};

describe('market prediction', () => {
  it('returns 0.5 for zero logistic coefficients', () => {
    expect(predict(models.logisticZero, { x: 42 }, 'btts')).toBe(0.5);
  });

  it('keeps logistic probabilities finite at extreme logits', () => {
    expect(predict(models.logisticPositiveExtreme, {}, 'btts')).toBe(1);
    expect(predict(models.logisticNegativeExtreme, {}, 'btts')).toBe(0);
  });

  it('returns null when a feature has zero variance', () => {
    expect(predict(models.logisticZeroVariance, models.zeroVarianceRow, 'over25')).toBeNull();
  });

  it('returns null for missing features and uses the core model as fallback', () => {
    expect(predict(models.logisticMissingFeature, models.missingRow, 'btts')).toBeNull();
    expect(
      predictWithFallback(
        models.logisticMissingFeature,
        models.logisticCore,
        models.missingRow,
        'btts',
      ),
    ).toBeCloseTo(1 / (1 + Math.exp(-1)), 12);
  });

  it('preserves tiny Poisson tails and abstains if both variants lack data', () => {
    const model = models.poisson;
    if (model.kind !== 'poisson') throw new Error('Expected Poisson fixture');
    const tiny = { ...model, homeAdvantage: 0, intercepts: { C: Math.log(5e-8) } };
    const probability = predict(tiny, models.poissonRow, 'over25');
    expect((probability ?? 0) / (1e-21 / 6)).toBeCloseTo(1, 6);
    expect(predictWithFallback(model, models.logisticCore, {}, 'btts')).toBeNull();
  });

  it('uses the Poisson BTTS and over-2.5 formulas', () => {
    const btts = predict(models.poisson, models.poissonRow, 'btts');
    const over25 = predict(models.poisson, models.poissonRow, 'over25');
    const lambdaHome = 3;
    const lambdaAway = 2;
    const total = lambdaHome + lambdaAway;

    expect(btts).toBeCloseTo((1 - Math.exp(-lambdaHome)) * (1 - Math.exp(-lambdaAway)), 12);
    expect(over25).toBeCloseTo(1 - Math.exp(-total) * (1 + total + total ** 2 / 2), 12);
  });
});
