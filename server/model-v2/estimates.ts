import {
  divisions,
  extraDivisions,
  fixtureDivision,
  type Division,
} from '../../src/domain/competitions';
import type { Fixture } from '../../src/domain/models';
import { shadowPredictions, MODEL_HASH, type ShadowMarket } from './features';
import { HISTORY_FROM } from './shadow';
import { predictM3 } from '../m3/predict';
import { M3_VERSION } from '../m3/version';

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
/** Markets of the combined Pro model: M2 (M1 pipeline) for btts/over25, M3 for over15. */
export type ProMarket = ShadowMarket | 'over15';
export interface ModelV2Estimates {
  modelHash: string;
  /** Version of the Over 1.5 part (M3). */
  over15Version?: string;
  generatedAt: string;
  markets: ProMarket[];
  fixtures: Record<string, Partial<Record<ProMarket, ModelV2Estimate>>>;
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
  const over15: { fixtureId: string; estimate: ModelV2Estimate }[][] = [];
  let cursor = 0;
  async function worker() {
    while (cursor < groups.length) {
      const index = cursor++;
      const group = groups[index];
      try {
        const rows = await history(group.division);
        // Belgium, the Netherlands and Portugal were only tested for Over 1.5
        // (docs/m3/extra-leagues.md): the other two markets keep Basis there.
        predictions[index] = extraDivisions.includes(group.division)
          ? []
          : shadowPredictions(rows, group.fixtures, asOf);
        // Over 1.5 comes from the M3 blend, with the same history and moment.
        over15[index] = group.fixtures.map((f) => {
          let pair: Record<string, number | string | null>;
          try {
            pair = predictM3(rows, f, asOf);
          } catch {
            pair = { m3_reason: 'calculation-error', m3_blend: null };
          }
          const blend = typeof pair.m3_blend === 'number' ? pair.m3_blend : null;
          return {
            fixtureId: f.id,
            estimate: {
              probability: blend,
              current: typeof pair.m3_weighted === 'number' ? pair.m3_weighted : null,
              league: typeof pair.m3_league === 'number' ? pair.m3_league : null,
              variant: blend === null ? null : M3_VERSION,
              missing: [],
              abstainReason: blend === null ? String(pair.m3_reason ?? 'missing-model') : null,
            },
          };
        });
      } catch {
        predictions[index] = []; // Isolate a missing league history.
        over15[index] = [];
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
  for (const rows of over15)
    for (const row of rows ?? []) (result[row.fixtureId] ??= {}).over15 = row.estimate;
  return {
    modelHash: MODEL_HASH,
    over15Version: M3_VERSION,
    generatedAt: asOf,
    markets: ['btts', 'over25', 'over15'],
    fixtures: result,
  };
}
export { HISTORY_FROM };
