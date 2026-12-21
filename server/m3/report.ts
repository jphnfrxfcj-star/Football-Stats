import type { ReportFixture, ReportPrediction, ReportResult } from '../model-v2/report';
import { LEAD_MS, TOLERANCE_MS } from '../model-v2/shadow';
import { M3_VERSION, M3_END } from './version';

import { QUALITY_VERSION } from './quality';
export interface M3Projection {
  q_version?: string | null;
  q_group?: number | null;
  q_probability?: number | null;
  q_reason?: string | null;
  m3_version?: string | null;
  m3_registered_at?: string | null;
  m3_reason?: string | null;
  m3_weighted?: number | null;
  m3_blend?: number | null;
}

const probability = (p: number | null | undefined): p is number =>
  typeof p === 'number' && p >= 0 && p <= 1;
const empty = () => ({
  abstained: 0,
  excluded: 0,
  pending: 0,
  settled: 0,
  observed: 0,
  weighted: 0,
  blend: 0,
  weightedBrier: 0,
  blendBrier: 0,
});
function summary(s: ReturnType<typeof empty>) {
  const mean = (value: number) => (s.settled ? value / s.settled : null);
  return {
    ...s,
    registered: s.pending + s.settled,
    observed: mean(s.observed),
    weighted: mean(s.weighted),
    blend: mean(s.blend),
    weightedBrier: mean(s.weightedBrier),
    blendBrier: mean(s.blendBrier),
  };
}

export function compareM3(
  fixtures: ReportFixture[],
  predictions: ReportPrediction[],
  latest: Map<string, ReportResult>,
  now: number,
) {
  const byId = new Map(fixtures.map((f) => [f.fixture_id, f]));
  const leagues = new Map<string, ReturnType<typeof empty>>();
  const total = empty();
  for (const p of predictions) {
    if (p.market !== 'over25' || p.m3_version !== M3_VERSION) continue;
    const f = byId.get(p.fixture_id);
    if (!f) continue;
    const league = leagues.get(f.division) ?? empty();
    leagues.set(f.division, league);
    const t = Date.parse(p.m3_registered_at ?? '');
    const kickoff = Date.parse(f.kickoff);
    const result = latest.get(f.fixture_id);
    const { m3_weighted: w, m3_blend: b } = p;
    for (const s of [total, league]) {
      if (
        !f.kickoff_known ||
        !(
          kickoff < M3_END &&
          t <= now &&
          t >= Date.parse(p.registered_at) &&
          Math.abs(kickoff - LEAD_MS - t) <= TOLERANCE_MS
        ) ||
        kickoff !== Date.parse(p.kickoff_at_registration ?? '') ||
        [f.status, result?.status].some(
          (status) => status === 'cancelled' || status === 'postponed',
        )
      ) {
        s.excluded++;
      } else if (p.m3_reason || !probability(w) || !probability(b)) {
        s.abstained++;
      } else if (
        kickoff > now ||
        !result ||
        result.status !== 'finished' ||
        result.home_goals === null ||
        result.away_goals === null
      ) {
        s.pending++;
      } else if (
        Date.parse(result.recorded_at) < kickoff ||
        result.home_goals < 0 ||
        result.away_goals < 0
      ) {
        s.excluded++;
      } else {
        const y = Number(result.home_goals + result.away_goals >= 2);
        s.settled++;
        s.observed += y;
        s.weighted += w;
        s.blend += b;
        s.weightedBrier += (w - y) ** 2;
        s.blendBrier += (b - y) ** 2;
      }
    }
  }
  return {
    ...summary(total),
    byDivision: [...leagues]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([division, s]) => ({ division, ...summary(s) })),
  };
}

// Reuse the same timing, postponement and result-revision rules for each paired cohort.
export function compareQuality(
  fixtures: ReportFixture[],
  predictions: ReportPrediction[],
  latest: Map<string, ReportResult>,
  now: number,
) {
  const pairs = predictions.filter(
    (p) => p.market === 'over25' && p.m3_version === M3_VERSION && p.q_version === QUALITY_VERSION,
  );
  function group(bit: number) {
    const rows = pairs
      .filter((p) => !bit || ((p.q_group ?? 0) & bit) !== 0)
      .map((p) => ({
        ...p,
        m3_reason: p.m3_reason || p.q_reason,
        m3_weighted: p.m3_blend,
        m3_blend: p.q_probability,
      }));
    const {
      pending,
      settled,
      abstained,
      excluded,
      observed,
      weighted,
      blend,
      weightedBrier,
      blendBrier,
    } = compareM3(fixtures, rows, latest, now);
    return {
      pending,
      settled,
      abstained,
      excluded,
      observed,
      pro: weighted,
      candidate: blend,
      proBrier: weightedBrier,
      candidateBrier: blendBrier,
    };
  }
  return {
    version: QUALITY_VERSION,
    all: group(0),
    weak: group(1),
    weak8: group(2),
    dependent: group(4),
  };
}
