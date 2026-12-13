import { LEAD_MS, TOLERANCE_MS } from './shadow';

export interface ReportFixture {
  fixture_id: string;
  division: string;
  home: string;
  away: string;
  kickoff: string;
  kickoff_known: boolean;
  status: string;
  first_seen: string;
}
export interface ReportPrediction {
  fixture_id: string;
  market: string;
  registered_at: string;
  league: number | null;
  existing: number | null;
  m1: number | null;
  m1_variant: string | null;
  abstain_reason: string | null;
}
export interface ReportResult {
  fixture_id: string;
  status: string;
  home_goals: number | null;
  away_goals: number | null;
  recorded_at: string;
}
export interface ReportRun {
  started_at: string;
  ok: boolean;
  report: { errors?: string[] } | null;
}

const MODELS = ['league', 'existing', 'm1'] as const;
type Model = (typeof MODELS)[number];
const EPS = 1e-12;

function outcome(market: string, r: ReportResult): 0 | 1 | null {
  if (r.status !== 'finished' || r.home_goals === null || r.away_goals === null) return null;
  if (market === 'btts') return r.home_goals > 0 && r.away_goals > 0 ? 1 : 0;
  if (market === 'over25') return r.home_goals + r.away_goals > 2 ? 1 : 0;
  return null;
}
const brier = (p: number, y: number) => (p - y) ** 2;
const logLoss = (p: number, y: number) =>
  -(y * Math.log(Math.max(p, EPS)) + (1 - y) * Math.log(Math.max(1 - p, EPS)));

/** Paired comparison on the same settled matches; a negative difference favours M1. */
export function buildShadowReport(
  fixtures: ReportFixture[],
  predictions: ReportPrediction[],
  results: ReportResult[],
  runs: ReportRun[],
  now = Date.now(),
) {
  const latest = new Map<string, ReportResult>();
  for (const r of [...results].sort((a, b) => a.recorded_at.localeCompare(b.recorded_at)))
    latest.set(r.fixture_id, r);
  const byFixture = new Map<string, ReportPrediction[]>();
  for (const p of predictions)
    byFixture.set(p.fixture_id, [...(byFixture.get(p.fixture_id) ?? []), p]);

  type Coverage = {
    division: string;
    planned: number;
    onTime: number;
    missed: number;
    lateInRegister: number;
    settled: number;
    abstained: number;
    upcomingRegistered: number;
  };
  const coverage = new Map<string, Coverage>();
  const missedList: { fixture: string; kickoff: string; reason: string }[] = [];
  // The trial starts when the first run filled the register. Matches whose registration
  // window had already closed by then were never measurable and stay out of coverage.
  const trialStart = fixtures.length
    ? Math.min(...fixtures.map((f) => Date.parse(f.first_seen)))
    : null;
  for (const f of fixtures) {
    if (trialStart !== null && Date.parse(f.kickoff) - LEAD_MS + TOLERANCE_MS < trialStart)
      continue;
    const row = coverage.get(f.division) ?? {
      division: f.division,
      planned: 0,
      onTime: 0,
      missed: 0,
      lateInRegister: 0,
      settled: 0,
      abstained: 0,
      upcomingRegistered: 0,
    };
    coverage.set(f.division, row);
    const result = latest.get(f.fixture_id);
    const registered = byFixture.get(f.fixture_id) ?? [];
    const passed = Date.parse(f.kickoff) <= now;
    if (!passed) {
      if (registered.length) row.upcomingRegistered++;
      continue;
    }
    // Postponed or cancelled matches are reported apart, outside score and coverage.
    if (result && result.status !== 'finished') continue;
    row.planned++;
    if (registered.length) {
      row.onTime++;
      if (registered.some((p) => p.abstain_reason)) row.abstained++;
      if (result) row.settled++;
    } else {
      row.missed++;
      const late = Date.parse(f.first_seen) > Date.parse(f.kickoff) - LEAD_MS + TOLERANCE_MS;
      if (late) row.lateInRegister++;
      missedList.push({
        fixture: `${f.home} – ${f.away}`,
        kickoff: f.kickoff,
        reason: late ? 'late-in-register' : 'no-registration',
      });
    }
  }

  const markets = ['btts', 'over25'].map((market) => {
    const rows: { y: number; p: Record<Model, number> }[] = [];
    for (const p of predictions) {
      if (p.market !== market || p.abstain_reason) continue;
      const r = latest.get(p.fixture_id);
      const y = r ? outcome(market, r) : null;
      if (y === null || p.league === null || p.existing === null || p.m1 === null) continue;
      rows.push({ y, p: { league: p.league, existing: p.existing, m1: p.m1 } });
    }
    const n = rows.length;
    const mean = (f: (row: (typeof rows)[number]) => number) =>
      n ? rows.reduce((s, row) => s + f(row), 0) / n : null;
    const models = Object.fromEntries(
      MODELS.map((m) => [
        m,
        { brier: mean((r) => brier(r.p[m], r.y)), logLoss: mean((r) => logLoss(r.p[m], r.y)) },
      ]),
    ) as Record<Model, { brier: number | null; logLoss: number | null }>;
    const diff = (ref: Model) => mean((r) => brier(r.p.m1, r.y) - brier(r.p[ref], r.y));
    return {
      market,
      settled: n,
      hitRate: mean((r) => r.y),
      models,
      m1VsExisting: diff('existing'),
      m1VsLeague: diff('league'),
    };
  });

  const ordered = [...runs].sort((a, b) => b.started_at.localeCompare(a.started_at));
  const lastOk = ordered.find((r) => r.ok);
  return {
    generatedAt: new Date(now).toISOString(),
    trialStart: trialStart === null ? null : new Date(trialStart).toISOString(),
    lastRun: ordered[0]?.started_at ?? null,
    lastSuccessfulRun: lastOk?.started_at ?? null,
    lastErrors: ordered[0]?.ok === false ? (ordered[0].report?.errors ?? []) : [],
    // The schedule runs every 15 minutes; an hour without success means processing stalled.
    stalled: !lastOk || now - Date.parse(lastOk.started_at) > 60 * 60_000,
    coverage: [...coverage.values()].sort((a, b) => a.division.localeCompare(b.division)),
    missed: missedList.sort((a, b) => b.kickoff.localeCompare(a.kickoff)).slice(0, 20),
    markets,
  };
}
export type ShadowReport = ReturnType<typeof buildShadowReport>;

type Db = import('@supabase/supabase-js').SupabaseClient;
async function all<T>(db: Db, table: string, columns: string): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db
      .from(table)
      .select(columns)
      .range(from, from + 999);
    if (error) throw new Error(`Model 2.0 report failed (${table}): ${error.message}`);
    rows.push(...((data ?? []) as T[]));
    if (!data || data.length < 1000) return rows;
  }
}
export async function loadShadowData(db: Db) {
  const [fixtures, predictions, results, runs] = await Promise.all([
    all<ReportFixture>(
      db,
      'mv2_fixtures',
      'fixture_id,division,home,away,kickoff,kickoff_known,status,first_seen',
    ),
    all<ExportPrediction>(
      db,
      'mv2_predictions',
      'fixture_id,market,registered_at,kickoff_at_registration,model_hash,missing,league,existing,m1,m1_variant,abstain_reason',
    ),
    all<ReportResult>(db, 'mv2_results', 'fixture_id,status,home_goals,away_goals,recorded_at'),
    db
      .from('mv2_runs')
      .select('started_at,ok,report')
      .order('started_at', { ascending: false })
      .limit(50)
      .then(({ data, error }) => {
        if (error) throw new Error(`Model 2.0 report failed (runs): ${error.message}`);
        return (data ?? []) as ReportRun[];
      }),
  ]);
  return { fixtures, predictions, results, runs };
}

export interface ExportPrediction extends ReportPrediction {
  kickoff_at_registration: string;
  model_hash: string;
  missing: string[];
}
const FORMAL_DIVISIONS = ['E0', 'SP1', 'I1', 'F1'];
const iso = (t: string) => new Date(t).toISOString();

/**
 * Control export in the format of scripts/model-v2/validation-report.mjs (one market).
 * Every planned match of the four formal leagues gets one record, including missed ones.
 */
export function buildShadowExport(
  market: 'btts' | 'over25',
  fixtures: ReportFixture[],
  predictions: ExportPrediction[],
  results: ReportResult[],
  modelHash: string,
  now = Date.now(),
) {
  const latest = new Map<string, ReportResult>();
  for (const r of [...results].sort((a, b) => a.recorded_at.localeCompare(b.recorded_at)))
    latest.set(r.fixture_id, r);
  const registered = new Map(
    predictions.filter((p) => p.market === market).map((p) => [p.fixture_id, p]),
  );
  const records = fixtures
    .filter((f) => FORMAL_DIVISIONS.includes(f.division) && Date.parse(f.kickoff) <= now)
    .sort((a, b) => a.kickoff.localeCompare(b.kickoff) || a.fixture_id.localeCompare(b.fixture_id))
    .map((f) => {
      const p = registered.get(f.fixture_id);
      const r = latest.get(f.fixture_id);
      const y = r ? outcome(market, r) : null;
      const exclusionReason =
        r?.status === 'postponed' || (p && iso(p.kickoff_at_registration) !== iso(f.kickoff))
          ? 'rescheduled'
          : r?.status === 'cancelled'
            ? 'cancelled'
            : y === null
              ? 'unsettled'
              : null;
      const missing = p
        ? [...p.missing, ...(p.abstain_reason ? [p.abstain_reason] : [])]
        : ['missed-registration'];
      return {
        eventKey: f.fixture_id,
        division: f.division,
        market,
        modelHash: p?.model_hash ?? modelHash,
        kickoffUtc: iso(f.kickoff),
        asOf: p ? iso(p.registered_at) : null,
        v2: p?.m1 ?? null,
        league: p?.league ?? null,
        minimum: p?.existing ?? null,
        y: exclusionReason ? null : y,
        missing,
        ...(exclusionReason ? { exclusionReason } : {}),
      };
    });
  return {
    market,
    records,
    review: {
      closedAt: null,
      expectedEvents: records.length,
      registerVerified: false,
      criticalRegression: null,
    },
  };
}
