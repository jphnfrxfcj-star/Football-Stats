import { createHash } from 'node:crypto';
import modelFile from '../../docs/model-v2/m1/model.json';
import { occurrence, weightedMarket } from '../../src/analysis/engine';
import { goalMarketProbability } from '../../src/analysis/combo-assessment';
import { leagueElo, type Match } from '../../src/analysis/v2/elo';
import { teamShots } from '../../src/analysis/v2/shots';
import { predict, type PredictionModel } from '../../src/analysis/v2/predict';
import type { Fixture, MatchData } from '../../src/domain/models';

/** The model fixed in docs/model-v2/decision.md. Any other artifact is refused. */
export const MODEL_HASH = '88413f34cbb36b348728c7dca66ac063ea90f60127bc99f3cdd3a128fd5098a3';
export const MARKETS = ['btts', 'over25'] as const;
export type ShadowMarket = (typeof MARKETS)[number];
/** Same base rule for all three methods: twenty earlier known league matches per club. */
const MINIMUM_HISTORY = 20;

type Artifact = {
  markets: Record<
    ShadowMarket,
    { selected: string; models: Record<string, PredictionModel & { scales?: { key: string }[] }> }
  >;
};

export function verifiedArtifact(file: unknown = modelFile): Artifact {
  const { modelHash, artifact } = file as { modelHash: string; artifact: Artifact };
  const actual = createHash('sha256').update(JSON.stringify(artifact)).digest('hex');
  if (actual !== MODEL_HASH || modelHash !== MODEL_HASH)
    throw new Error('Model 2.0 artifact does not match the fixed M1 hash');
  return artifact;
}

export interface ShadowPrediction {
  fixtureId: string;
  market: ShadowMarket;
  league: number | null;
  weighted: number | null;
  poisson: number | null;
  existing: number | null;
  m1: number | null;
  m1Variant: string | null;
  missing: string[];
  abstainReason: string | null;
  historyUntil: string | null;
  features: Record<string, number | string | null>;
  inputHash: string;
}

const seasonOf = (f: Fixture) => /^free-fixture-(\d{4})-/.exec(f.id)?.[1] ?? 'unknown';
const dayOf = (f: Fixture) => f.sourceDate ?? f.kickoff.slice(0, 10);
const finished = (f: Fixture) =>
  f.status === 'finished' && f.homeGoals !== null && f.awayGoals !== null;
const includes = (f: Fixture, team: string) => f.home.id === team || f.away.id === team;
const asMatch = (f: Fixture): Match => ({
  id: f.id,
  date: dayOf(f),
  season: seasonOf(f),
  home: { id: f.home.id },
  away: { id: f.away.id },
  status: f.status,
  homeGoals: f.homeGoals,
  awayGoals: f.awayGoals,
});
const round = (value: number | null) =>
  value === null || !Number.isFinite(value) ? null : Math.round(value * 1e9) / 1e9;

/**
 * Compute the three registered estimates for upcoming fixtures of ONE league.
 * `history` holds that league's matches since 2022/23; only matches finished on an earlier
 * day and before `asOf` are used, so the registration never sees later information.
 */
export function shadowPredictions(
  history: readonly Fixture[],
  targets: readonly Fixture[],
  asOf: string,
  artifact = verifiedArtifact(),
): ShadowPrediction[] {
  const targetIds = new Set(targets.map((t) => t.id));
  const known = history.filter(
    (f) => finished(f) && !targetIds.has(f.id) && Date.parse(f.kickoff) < Date.parse(asOf),
  );
  const elo = leagueElo([
    ...known.map(asMatch),
    ...targets.map((t) => ({
      ...asMatch(t),
      status: 'scheduled',
      homeGoals: null,
      awayGoals: null,
    })),
  ]);
  const output: ShadowPrediction[] = [];
  for (const target of targets) {
    const day = dayOf(target);
    const earlier = known
      .filter((f) => dayOf(f) < day)
      .sort((a, b) => b.kickoff.localeCompare(a.kickoff) || b.id.localeCompare(a.id));
    const recent = (team: string) => earlier.filter((f) => includes(f, team)).slice(0, 60);
    const homeHistory = recent(target.home.id),
      awayHistory = recent(target.away.id);
    const rating = elo.get(target.id)!;
    const shots = {
      home: teamShots(earlier, target.home.id, `${day}T00:00:00Z`),
      away: teamShots(earlier, target.away.id, `${day}T00:00:00Z`),
    };
    const shared = {
      gap: round(Math.abs(rating.home.rating - rating.away.rating) / 100),
      homeOnTargetFor: round(shots.home.shotsOnTargetFor.mean),
      homeOnTargetAgainst: round(shots.home.shotsOnTargetAgainst.mean),
      awayOnTargetFor: round(shots.away.shotsOnTargetFor.mean),
      awayOnTargetAgainst: round(shots.away.shotsOnTargetAgainst.mean),
    };
    for (const market of MARKETS) {
      const labelled = earlier.filter((f) => occurrence(f, f.home.id, market) !== null);
      const successes = labelled.filter((f) => occurrence(f, f.home.id, market)).length;
      const league = round((successes + 1) / (labelled.length + 2));
      let abstainReason: string | null = null;
      if (homeHistory.length < MINIMUM_HISTORY || awayHistory.length < MINIMUM_HISTORY)
        abstainReason = 'short-history';
      else if (
        [
          [homeHistory, target.home.id],
          [awayHistory, target.away.id],
        ].some(([rows, team]) =>
          (rows as Fixture[])
            .slice(0, MINIMUM_HISTORY)
            .some((f) => occurrence(f, team as string, market) === null),
        )
      )
        abstainReason = 'missing-history-label';
      let weighted: number | null = null,
        poisson: number | null = null;
      if (!abstainReason) {
        // The research pipeline dates every match at the start of its day; keep that
        // convention so recency and head-to-head weights are identical.
        const daily = (rows: Fixture[]) =>
          rows.map((f) => ({ ...f, kickoff: `${dayOf(f)}T00:00:00.000Z` }));
        const data: MatchData = {
          fixture: { ...target, status: 'scheduled', kickoff: `${day}T00:00:00.000Z` },
          homeHistory: daily(homeHistory),
          awayHistory: daily(awayHistory),
          h2h: daily(
            earlier
              .filter((f) => includes(f, target.home.id) && includes(f, target.away.id))
              .slice(0, 10),
          ),
          source: 'live',
          updatedAt: asOf,
          warnings: [],
        };
        const w = weightedMarket(data, market).probability;
        const p = goalMarketProbability(data, market);
        weighted = w !== null && Number.isFinite(w) ? round(w / 100) : null;
        poisson = p !== null && Number.isFinite(p) ? round(p / 100) : null;
        if (weighted === null || poisson === null) abstainReason = 'missing-model';
      }
      const choice = artifact.markets[market];
      const row = { league, ...shared } as Record<string, number | null>;
      const selected = choice.models[choice.selected];
      const missing = (selected.scales ?? [])
        .map((s) => s.key)
        .filter((key) => row[key] === null || row[key] === undefined);
      const variant = missing.includes('league') ? null : missing.length ? 'core' : choice.selected;
      const features = {
        league,
        ...shared,
        homeHistory: homeHistory.length,
        awayHistory: awayHistory.length,
      };
      const m1 =
        abstainReason || !variant ? null : round(predict(choice.models[variant], row, market));
      const value = {
        fixtureId: target.id,
        market,
        league: abstainReason ? null : league,
        weighted: abstainReason ? null : weighted,
        poisson: abstainReason ? null : poisson,
        existing: abstainReason ? null : Math.min(weighted!, poisson!),
        m1,
        m1Variant: abstainReason ? null : variant,
        missing,
        abstainReason,
        historyUntil: earlier[0] ? dayOf(earlier[0]) : null,
        features,
      };
      output.push({
        ...value,
        inputHash: createHash('sha256')
          .update(JSON.stringify({ target: [target.id, target.kickoff], value }))
          .digest('hex'),
      });
    }
  }
  return output;
}
