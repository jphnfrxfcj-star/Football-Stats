import { divisions, fixtureDivision, type Division } from '../../src/domain/competitions';
import type { Fixture } from '../../src/domain/models';
import { shadowPredictions, MODEL_HASH, type ShadowMarket } from './features';
import { HISTORY_FROM } from './shadow';

/** One Model 2.0 estimate for one market, as shown next to the current model. */
export interface ModelV2Estimate {
  /** M1 probability (0–1), or null when M1 abstains. */
  probability: number | null;
  /** The current model's registered comparison value: minimum of weighted and Poisson. */
  current: number | null;
  league: number | null;
  variant: string | null;
  missing: string[];
  abstainReason: string | null;
}
export interface ModelV2Estimates {
  modelHash: string;
  generatedAt: string;
  /** Only btts and over25 have a Model 2.0 estimate. */
  markets: ShadowMarket[];
  fixtures: Record<string, Partial<Record<ShadowMarket, ModelV2Estimate>>>;
}

/**
 * Live Model 2.0 estimates for display. They use exactly the registered M1 pipeline, but
 * are never stored: the formal and trial measurements only use the 24-hour registration.
 */
export async function modelV2Estimates(
  fixtures: readonly Fixture[],
  history: (division: Division) => Promise<Fixture[]>,
  now = Date.now(),
): Promise<ModelV2Estimates> {
  const asOf = new Date(now).toISOString();
  const targets = fixtures.filter(
    (f) =>
      f.id.startsWith('free-fixture-') &&
      f.status === 'scheduled' &&
      f.kickoffKnown !== false &&
      Date.parse(f.kickoff) > now,
  );
  // Overlap history reads, with at most two leagues in flight per request.
  // Collect in division order so a slow or unavailable league cannot reorder the result.
  const groups = divisions
    .map((division) => ({
      division,
      fixtures: targets.filter((f) => fixtureDivision(f) === division),
    }))
    .filter((group) => group.fixtures.length);
  const predictions: ReturnType<typeof shadowPredictions>[] = [];
  let cursor = 0;
  async function worker() {
    while (cursor < groups.length) {
      const index = cursor++;
      const group = groups[index];
      try {
        predictions[index] = shadowPredictions(await history(group.division), group.fixtures, asOf);
      } catch {
        predictions[index] = []; // Isolate a missing league history.
      }
    }
  }
  await Promise.all([worker(), worker()]);
  const result: ModelV2Estimates['fixtures'] = {};
  for (const rows of predictions) {
    for (const p of rows)
      (result[p.fixtureId] ??= {})[p.market] = {
        probability: p.m1,
        current: p.existing,
        league: p.league,
        variant: p.m1Variant,
        missing: p.missing,
        abstainReason: p.abstainReason,
      };
  }
  return {
    modelHash: MODEL_HASH,
    generatedAt: asOf,
    markets: ['btts', 'over25'],
    fixtures: result,
  };
}
export { HISTORY_FROM };
