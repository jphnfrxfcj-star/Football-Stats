import type { Probability } from './probability';
import { extraDivisions, type Division } from '../domain/competitions';
import type { MarketsReport } from './combinations';
import type { ModelV2Estimates } from '../../server/model-v2/estimates';

/**
 * Pro combines two research models into one: M2 (the Model 2.0 M1 pipeline) for both
 * teams to score and Over 2.5, and M3 (`over15-blend-v1`) for Over 1.5. Every other
 * market keeps the Basis model.
 */
export const PRO_MARKETS = ['btts', 'over25', 'over15'] as const;
/** Belgium, the Netherlands and Portugal only have Pro for Over 1.5. */
export const proMarkets = (division: Division): readonly ProMarket[] =>
  extraDivisions.includes(division) ? ['over15'] : PRO_MARKETS;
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

/** One market in the match analysis, with the model that its chance comes from. */
export interface ModelProbability extends Probability {
  source: 'basis' | 'pro';
}
/** The chosen model per market: Pro where it has an estimate, otherwise Basis. */
export function modelProbabilities(
  probabilities: Probability[],
  estimates: ModelV2Estimates | null | undefined,
  fixtureId: string,
): ModelProbability[] {
  return probabilities.map((p) => {
    const value = proProbability(estimates, fixtureId, p.key);
    if (value === null) return { ...p, source: 'basis' };
    const variant = estimates?.fixtures[fixtureId]?.[p.key as ProMarket]?.variant;
    const known = p.confidence !== 'Onvoldoende' && p.value !== null;
    return {
      ...p,
      value,
      source: 'pro',
      factors: [
        proExplanation[variant === 'core' ? 'core' : (p.key as ProMarket)],
        ...(known ? [`Basis geeft ${p.value!.toFixed(0)}%.`] : []),
        // The recent counts are facts; the last line describes how Basis weighs them.
        ...p.factors.slice(0, -1),
      ],
    };
  });
}
/** What the fixed models use: docs/model-v2/decision.md and docs/m3/README.md. */
const proExplanation: Record<ProMarket | 'core', string> = {
  btts: 'Pro weegt het competitiegemiddelde en het krachtsverschil tussen de ploegen (Elo).',
  over25:
    'Pro weegt het competitiegemiddelde en de schoten op doel, voor en tegen, van beide ploegen.',
  over15:
    'Pro weegt het competitiegemiddelde, de kans van Basis en de sterkte van de tegenstanders.',
  core: 'Pro gebruikt hier alleen het competitiegemiddelde; andere gegevens ontbreken.',
};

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
