import { describe, expect, it } from 'vitest';
import { modelV2Estimates } from '../../server/model-v2/estimates';
import { shadowPredictions } from '../../server/model-v2/features';
import { asFixture, league } from './fixtures/synthetic-league';

const rows = league();
const target = rows[170];
const history = rows.filter((r) => r.date < target.date).map((r) => asFixture(r));
const scheduled = asFixture(target, true);
const before = Date.parse(`${target.date}T00:00:00Z`);

describe('Model 2.0 display estimates', () => {
  it('returns exactly the registered M1 pipeline for btts and over25', async () => {
    const result = await modelV2Estimates([scheduled], async () => history, before);
    const expected = shadowPredictions(history, [scheduled], new Date(before).toISOString());
    expect(result.markets).toEqual(['btts', 'over25']);
    expect(result.modelHash).toMatch(/^88413f34/);
    for (const p of expected) {
      const e = result.fixtures[scheduled.id][p.market]!;
      expect(e.probability).toBe(p.m1);
      expect(e.current).toBe(p.existing);
      expect(e.variant).toBe(p.m1Variant);
    }
  });
  it('skips started, unknown-kickoff and foreign fixtures', async () => {
    const result = await modelV2Estimates(
      [
        { ...scheduled, kickoffKnown: false },
        { ...scheduled, id: 'api-123' },
      ],
      async () => history,
      before,
    );
    expect(result.fixtures).toEqual({});
    const late = await modelV2Estimates(
      [scheduled],
      async () => history,
      Date.parse(scheduled.kickoff) + 1,
    );
    expect(late.fixtures).toEqual({});
  });
  it('leaves a league out when its history cannot be read', async () => {
    const result = await modelV2Estimates(
      [scheduled],
      async () => {
        throw new Error('bron weg');
      },
      before,
    );
    expect(result.fixtures).toEqual({});
  });
});
