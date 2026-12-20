import type { Probability } from './probability';
import type { MarketsReport } from './combinations';
import type { ModelV2Estimates } from '../../server/model-v2/estimates';

/**
 * Pro combines two research models into one: M2 (the Model 2.0 M1 pipeline) for both
 * teams to score and Over 2.5, and M3 (`over15-blend-v1`) for Over 1.5. Every other
 * market keeps the Basis model.
 */
export const PRO_MARKETS = ['btts', 'over25', 'over15'] as const;
export type ProMarket = (typeof PRO_MARKETS)[number];
export const isProMarket = (market: string): market is ProMarket =>
  (PRO_MARKETS as readonly string[]).includes(market);

/** Pro probability in percent, or null when Pro has no estimate for this fixture and market. */
export function proProbability(
  estimates: ModelV2Estimates | null | undefined,
  fixtureId: string,
  market: string,
): number | null {
  if (!isProMarket(market)) return null;
  const value = estimates?.fixtures[fixtureId]?.[market]?.probability;
  return typeof value === 'number' && Number.isFinite(value) && value > 0 && value < 1
    ? value * 100
    : null;
}

/** Replace Basis probabilities by Pro where Pro has an estimate (spotlight cards). */
export function withProProbabilities<
  T extends { fixture: { id: string }; probabilities: Probability[] },
>(matches: T[], estimates: ModelV2Estimates | null): T[] {
  if (!estimates) return matches;
  return matches.map((m) => ({
    ...m,
    probabilities: m.probabilities.map((p) => {
      const pro = proProbability(estimates, m.fixture.id, p.key);
      return pro === null ? p : { ...p, value: pro, factors: [...p.factors, 'Pro'] };
    }),
  }));
}

/** Give combi selections the Pro probability where Pro covers the market (price check). */
export function withProSelections(
  report: MarketsReport,
  estimates: ModelV2Estimates | null,
): MarketsReport {
  if (!estimates) return report;
  return {
    ...report,
    selections: report.selections.map((s) => {
      const pro = proProbability(estimates, s.fixture.id, s.market);
      return pro === null || !s.model ? s : { ...s, model: { ...s.model, proProbability: pro } };
    }),
  };
}
