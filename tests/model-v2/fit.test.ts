import { expect, it } from 'vitest';
import { predict } from '../../src/analysis/v2/predict';

const fitter = '../../scripts/model-v2/fit.mjs';

it('fits a constant training column and preserves the unpenalized intercept after export', async () => {
  const { fitLogistic } = await import(fitter);
  const rows = [0, 1, 1, 1].map((y) => ({ league: 0.5, y }));
  const trained = fitLogistic(rows, ['league']);
  expect(trained.scales[0].sd).toBe(1);
  expect(trained.coefficients[0]).toBe(0);
  const saved = JSON.parse(JSON.stringify(trained));
  expect(predict(saved, { league: 0.5 }, 'btts')).toBeCloseTo(0.75, 9);
  expect(() => fitLogistic(rows, ['missing'])).toThrow();
});

it('reproduces training goal rates with identical home and away counts', async () => {
  const { fitPoisson } = await import(fitter);
  const row = { division: 'SP1', homeAttack: 1, awayAttack: 1, homeConceded: 1, awayConceded: 1 };
  const trained = fitPoisson([{ ...row, homeGoals: 2, awayGoals: 2 }]);
  const saved = JSON.parse(JSON.stringify(trained));
  expect(predict(saved, row, 'btts')).toBeCloseTo((1 - Math.exp(-2)) ** 2, 9);
  expect(predict(saved, row, 'over25')).toBeCloseTo(1 - 13 * Math.exp(-4), 9);
});
