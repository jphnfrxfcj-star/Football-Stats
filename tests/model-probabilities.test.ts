import { afterEach, expect, it } from 'vitest';
import { modelProbabilities } from '../src/analysis/pro';
import { probabilities } from '../src/analysis/probability';
import { demoMatch } from '../src/demo/data';
import { setLanguage, t } from '../src/i18n';
import type { ModelV2Estimates } from '../server/model-v2/estimates';

afterEach(() => setLanguage('nl'));
const data = demoMatch('demo-2026-12-20-0')!;
const basis = probabilities(data);
const of = (key: string) => basis.find((p) => p.key === key)!;
const estimate = (probability: number | null, variant = 'shots') => ({
  probability,
  variant,
  current: null,
  league: null,
  missing: [],
  abstainReason: null,
});
const pro = (markets: ModelV2Estimates['fixtures'][string], id = data.fixture.id) =>
  modelProbabilities(
    basis,
    { modelHash: '', generatedAt: '', markets: [], fixtures: { [id]: markets } },
    data.fixture.id,
  );
const pick = (rows: ReturnType<typeof pro>, key: string) => rows.find((p) => p.key === key)!;

it('uses Pro per market and keeps Basis everywhere else', () => {
  const rows = pro({
    over25: estimate(0.412),
    over15: estimate(null),
    btts: estimate(0.59, 'elo'),
  });
  expect(rows.map((p) => p.key)).toEqual(basis.map((p) => p.key));
  expect(pick(rows, 'over25')).toMatchObject({ source: 'pro', label: 'Over 2.5' });
  expect(pick(rows, 'over25').value).toBeCloseTo(41.2);
  expect(pick(rows, 'btts')).toMatchObject({ source: 'pro', value: 59 });
  for (const key of ['home', 'draw', 'away', 'over15', 'over35'])
    expect(pick(rows, key)).toEqual({ ...of(key), source: 'basis' });
});

it('keeps Basis without estimates or with those of another match', () => {
  for (const rows of [
    modelProbabilities(basis, null, data.fixture.id),
    modelProbabilities(basis, undefined, data.fixture.id),
    pro({ over25: estimate(0.4) }, 'another'),
    pro({ over25: estimate(0), btts: estimate(1) }),
  ])
    expect(rows).toEqual(basis.map((p) => ({ ...p, source: 'basis' })));
});

it('explains the model that gave the chance', () => {
  const rows = pro({
    over25: estimate(0.412),
    btts: estimate(0.59, 'core'),
    over15: estimate(0.7, 'over15-blend-v1'),
  });
  const factors = pick(rows, 'over25').factors;
  expect(factors[0]).toContain('schoten op doel');
  expect(factors[1]).toBe(`Basis geeft ${of('over25').value!.toFixed(0)}%.`);
  // The counts stay, the sentence about the weighting of Basis goes.
  expect(factors.slice(2)).toEqual(of('over25').factors.slice(0, 3));
  expect(factors.join()).not.toContain('Beta');
  expect(pick(rows, 'btts').factors[0]).toContain('alleen het competitiegemiddelde');
  expect(pick(rows, 'over15').factors[0]).toContain('sterkte van de tegenstanders');
  setLanguage('en');
  expect(t(factors[0])).toMatch(/^Pro weighs the league average and the shots on target/);
  expect(t(factors[1])).toMatch(/^Basic gives \d+%\.$/);
  expect(t(pick(rows, 'btts').factors[0])).toMatch(/^Pro only uses the league average/);
  expect(t(pick(rows, 'over15').factors[0])).toMatch(/^Pro weighs/);
});

it('does not quote a Basis chance that rests on too few matches', () => {
  const thin = basis.map((p) => ({ ...p, confidence: 'Onvoldoende' as const }));
  const [row] = modelProbabilities(
    thin.filter((p) => p.key === 'over25'),
    {
      modelHash: '',
      generatedAt: '',
      markets: [],
      fixtures: { [data.fixture.id]: { over25: estimate(0.4) } },
    },
    data.fixture.id,
  );
  expect(row.value).toBeCloseTo(40);
  expect(row.factors.join()).not.toContain('Basis geeft');
});
