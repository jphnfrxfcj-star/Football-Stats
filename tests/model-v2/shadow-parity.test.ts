import { describe, expect, it } from 'vitest';
// @ts-expect-error The research script is plain JavaScript without type declarations.
import { days, evaluateMarket } from '../../scripts/model-v2/evaluate.mjs';
import { occurrence, weightedMarket } from '../../src/analysis/engine';
import { goalMarketProbability } from '../../src/analysis/combo-assessment';
import { leagueElo } from '../../src/analysis/v2/elo';
import { leagueShots } from '../../src/analysis/v2/shots';
import { predict } from '../../src/analysis/v2/predict';
import { shadowPredictions, verifiedArtifact } from '../../server/model-v2/features';

import { asFixture, league } from './fixtures/synthetic-league';

describe('Model 2.0 live features reproduce the research pipeline', () => {
  const rows = league();
  const artifact = verifiedArtifact();
  const research = Object.fromEntries(
    (['btts', 'over25'] as const).map((market) => [
      market,
      new Map(
        evaluateMarket(rows, market, { occurrence, weightedMarket, goalMarketProbability }).map(
          (s: { id: string }) => [s.id, s],
        ),
      ),
    ]),
  );
  const elo = leagueElo(rows);
  const shots = leagueShots(days(rows));

  for (const index of [150, 170, 179]) {
    it(`matches every value for target ${index}`, () => {
      const target = rows[index];
      const history = rows.filter((r) => r.date < target.date).map((r) => asFixture(r));
      const live = shadowPredictions(
        history,
        [asFixture(target, true)],
        `${target.date}T00:00:00Z`,
        artifact,
      );
      const rating = elo.get(target.id)!;
      const shot = shots.get(target.id)!;
      const gap = Math.abs(rating.home.rating - rating.away.rating) / 100;
      for (const p of live) {
        const ref = research[p.market].get(target.id) as {
          league: number;
          weighted: number;
          poisson: number;
          minimum: number;
          reason?: string;
        };
        expect(ref.reason ?? null).toBe(p.abstainReason);
        expect(p.league).toBeCloseTo(ref.league, 8);
        expect(p.weighted).toBeCloseTo(ref.weighted, 8);
        expect(p.poisson).toBeCloseTo(ref.poisson, 8);
        expect(p.existing).toBeCloseTo(ref.minimum, 8);
        expect(p.features.gap).toBeCloseTo(gap, 8);
        expect(p.features.homeOnTargetFor).toBeCloseTo(shot.home.shotsOnTargetFor.mean!, 8);
        expect(p.features.awayOnTargetAgainst).toBeCloseTo(shot.away.shotsOnTargetAgainst.mean!, 8);
        const choice = artifact.markets[p.market];
        const row = {
          league: ref.league,
          gap,
          homeOnTargetFor: shot.home.shotsOnTargetFor.mean,
          homeOnTargetAgainst: shot.home.shotsOnTargetAgainst.mean,
          awayOnTargetFor: shot.away.shotsOnTargetFor.mean,
          awayOnTargetAgainst: shot.away.shotsOnTargetAgainst.mean,
        };
        expect(p.m1Variant).toBe(choice.selected);
        expect(p.m1).toBeCloseTo(predict(choice.models[choice.selected], row, p.market)!, 8);
      }
    });
  }

  it('abstains for every method when a club has fewer than twenty earlier matches', () => {
    const target = rows[30];
    const history = rows.filter((r) => r.date < target.date).map((r) => asFixture(r));
    const live = shadowPredictions(history, [asFixture(target, true)], `${target.date}T00:00:00Z`);
    for (const p of live) {
      expect(p.abstainReason).toBe('short-history');
      expect([p.league, p.weighted, p.poisson, p.existing, p.m1]).toEqual([
        null,
        null,
        null,
        null,
        null,
      ]);
    }
  });

  it('ignores results that were not yet known at registration time', () => {
    const target = rows[170];
    const before = rows.filter((r) => r.date < target.date).map((r) => asFixture(r));
    const leaked = rows.map((r) => asFixture(r)).filter((r) => r.id !== target.id);
    const asOf = `${target.date}T00:00:00Z`;
    const clean = shadowPredictions(before, [asFixture(target, true)], asOf);
    const withFuture = shadowPredictions(leaked, [asFixture(target, true)], asOf);
    expect(withFuture).toEqual(clean);
  });

  it('refuses an artifact that differs from the fixed hash', () => {
    expect(() => verifiedArtifact({ modelHash: 'x', artifact: {} })).toThrow('fixed M1 hash');
  });
});
