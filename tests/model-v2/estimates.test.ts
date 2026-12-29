import { describe, expect, it } from 'vitest';
import {
  competitionLeague,
  divisions,
  extraDivisions,
  fixtureDivision,
} from '../../src/domain/competitions';
import { modelV2Estimates } from '../../server/model-v2/estimates';
import { shadowPredictions } from '../../server/model-v2/features';
import { predictM3 } from '../../server/m3/predict';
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
    expect(result.markets).toEqual(['btts', 'over25', 'over15']);
    expect(result.modelHash).toMatch(/^88413f34/);
    for (const p of expected) {
      const e = result.fixtures[scheduled.id][p.market]!;
      expect(e.probability).toBe(p.m1);
      expect(e.current).toBe(p.existing);
      expect(e.variant).toBe(p.m1Variant);
    }
  });
  it('adds Over 1.5 from the M3 blend with the same history and moment (Pro)', async () => {
    const result = await modelV2Estimates([scheduled], async () => history, before);
    const pair = predictM3(history, scheduled, new Date(before).toISOString());
    const e = result.fixtures[scheduled.id].over15!;
    expect(result.over15Version).toBe('over15-blend-v1');
    expect(e.variant).toBe('over15-blend-v1');
    if (typeof pair.m3_blend === 'number') expect(e.probability).toBe(pair.m3_blend);
    else expect(e.probability).toBeNull();
    expect(e.current).toBe(pair.m3_weighted);
  });
  it('gives Over 1.5 a reason instead of a probability when M3 abstains', async () => {
    const result = await modelV2Estimates([scheduled], async () => history.slice(-30), before);
    const e = result.fixtures[scheduled.id]?.over15;
    expect(e?.probability).toBeNull();
    expect(e?.abstainReason).toBe('short-history');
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

it('overlaps at most two league histories and preserves division order despite a failure', async () => {
  const fixtures = divisions.map((d) => ({
    ...scheduled,
    id: scheduled.id + '-' + d,
    league: competitionLeague(d),
  }));
  let active = 0,
    peak = 0;
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const called: string[] = [];
  const task = modelV2Estimates(
    fixtures,
    async (d) => {
      called.push(d);
      peak = Math.max(peak, ++active);
      try {
        if (d === divisions[0]) await gate;
        if (d === divisions[1]) throw new Error('one league offline');
        return history;
      } finally {
        active--;
      }
    },
    before,
  );
  expect(called).toEqual(divisions.slice(0, 2));
  release();
  const result = await task;
  expect(peak).toBe(2);
  expect(called).toEqual(divisions);
  expect(Object.keys(result.fixtures)).toEqual(
    expect.arrayContaining(fixtures.filter((_, i) => i !== 1).map((f) => f.id)),
  );
  expect(Object.keys(result.fixtures)).toHaveLength(divisions.length - 1);
  // Belgium, the Netherlands and Portugal: Over 1.5 only, the rest stays with Basis.
  for (const f of fixtures.filter((_, i) => i !== 1))
    expect(Object.keys(result.fixtures[f.id]).sort()).toEqual(
      extraDivisions.includes(fixtureDivision(f)) ? ['over15'] : ['btts', 'over15', 'over25'],
    );
  expect(result.generatedAt).toBe(new Date(before).toISOString());
});
