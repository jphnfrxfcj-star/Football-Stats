import { compareQuality, compareM3, type M3Projection } from '../m3/report';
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
export interface ReportPrediction extends M3Projection {
  fixture_id: string;
  market: string;
  registered_at: string;
  kickoff_at_registration?: string;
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

const FORMAL_START = Date.parse('2027-07-01T00:00:00Z');
const FORMAL_END = Date.parse('2034-07-01T00:00:00Z');
export const CLOSE = Date.parse('2034-07-08T00:00:00Z');
type Phase = 'trial' | 'formal';
export interface ReportPrice {
  fixture_id: string;
  market: string;
  observed_at: string;
}

function cohort(fixtures: ReportFixture[], results: ReportResult[], phase: Phase, now: number) {
  const trialStart = fixtures.length
    ? Math.min(...fixtures.map((f) => Date.parse(f.first_seen)))
    : null;
  const latest = new Map<string, ReportResult>();
  const cutoff = Math.min(now, CLOSE);
  for (const r of results) {
    const prev = latest.get(r.fixture_id);
    const time = Date.parse(r.recorded_at);
    if (time <= cutoff && (!prev || time >= Date.parse(prev.recorded_at)))
      latest.set(r.fixture_id, r);
  }
  const eligible = fixtures.filter((f) => {
    const time = Date.parse(f.kickoff);
    return phase === 'trial'
      ? time < FORMAL_START && trialStart !== null && time - LEAD_MS + TOLERANCE_MS >= trialStart
      : time >= FORMAL_START && time < FORMAL_END;
  });
  return { trialStart, latest, eligible };
}

function exclusion(
  f: ReportFixture,
  registrations: ReportPrediction[],
  r: ReportResult | undefined,
) {
  if (r?.status === 'cancelled' || f.status === 'cancelled') return 'cancelled';
  if (
    r?.status === 'postponed' ||
    f.status === 'postponed' ||
    registrations.some(
      (p) =>
        p.kickoff_at_registration &&
        Date.parse(p.kickoff_at_registration) !== Date.parse(f.kickoff),
    )
  )
    return 'rescheduled';
  if (!r || outcome('btts', r) === null) return 'unsettled';
  return null;
}

/** Paired comparison on the same settled matches; a negative difference favours M1. */
export function buildShadowReport(
  fixtures: ReportFixture[],
  predictions: ReportPrediction[],
  results: ReportResult[],
  runs: ReportRun[],
  now = Date.now(),
  prices: ReportPrice[] = [],
) {
  const phase = now < FORMAL_START ? 'trial' : now < CLOSE ? 'formal' : 'closed';
  const scoresHidden = phase !== 'trial';
  const { trialStart, latest, eligible } = cohort(
    fixtures,
    results,
    scoresHidden ? 'formal' : 'trial',
    now,
  );
  const scoreable = new Set<string>();
  const observations = new Map<string, number>();
  for (const price of prices) {
    const key = price.fixture_id + ':' + price.market;
    const time = Date.parse(price.observed_at);
    if (Number.isFinite(time)) observations.set(key, Math.max(time, observations.get(key) ?? 0));
  }
  const byFixture = new Map<string, ReportPrediction[]>();
  for (const p of predictions)
    byFixture.set(p.fixture_id, [...(byFixture.get(p.fixture_id) ?? []), p]);

  type Coverage = {
    division: string;
    planned: number;
    coreFallbacks: number;
    missingPrices: number;
    unknownKickoffs: number;
    oldestPriceMinutes: number | null;
    excluded: number;
    onTime: number;
    missed: number;
    lateInRegister: number;
    settled: number;
    abstained: number;
    upcomingRegistered: number;
  };
  const coverage = new Map<string, Coverage>();
  const missedList: { fixture: string; kickoff: string; reason: string }[] = [];
  for (const f of eligible) {
    const row: Coverage = coverage.get(f.division) ?? {
      division: f.division,
      planned: 0,
      coreFallbacks: 0,
      missingPrices: 0,
      unknownKickoffs: 0,
      oldestPriceMinutes: null,
      excluded: 0,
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
    const reason = exclusion(f, registered, result);
    if (reason && (reason !== 'unsettled' || phase === 'closed')) {
      row.excluded++;
      continue;
    }
    if (!f.kickoff_known) row.unknownKickoffs++;
    for (const p of registered) {
      if (p.m1_variant === 'core') row.coreFallbacks++;
      const observed = observations.get(f.fixture_id + ':' + p.market);
      if (observed === undefined) row.missingPrices++;
      else
        row.oldestPriceMinutes = Math.max(
          row.oldestPriceMinutes ?? 0,
          Math.floor((Date.parse(p.registered_at) - observed) / 60000),
        );
    }
    const passed = Date.parse(f.kickoff) <= now;
    if (!passed) {
      if (registered.length) row.upcomingRegistered++;
      continue;
    }
    if (!scoresHidden && !reason && FORMAL_DIVISIONS.includes(f.division))
      scoreable.add(f.fixture_id);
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
      if (!scoreable.has(p.fixture_id) || p.market !== market || p.abstain_reason) continue;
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
    phase,
    scoresHidden,
    ...(!scoresHidden
      ? {
          m3: compareM3(fixtures, predictions, latest, now),
          quality: compareQuality(fixtures, predictions, latest, now),
        }
      : {}),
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
    const query = db.from(table).select(columns);
    const ordered =
      table === 'mv2_predictions'
        ? query.order('fixture_id').order('market')
        : query.order(table === 'mv2_fixtures' ? 'fixture_id' : 'id');
    const { data, error } = await ordered.range(from, from + 999);
    if (error) throw new Error(`Model 2.0 report failed (${table}): ${error.message}`);
    rows.push(...((data ?? []) as T[]));
    if (!data || data.length < 1000) return rows;
  }
}
export async function loadShadowData(db: Db) {
  const [fixtures, predictions, results, prices, runs] = await Promise.all([
    all<ReportFixture>(
      db,
      'mv2_fixtures',
      'fixture_id,division,home,away,kickoff,kickoff_known,status,first_seen',
    ),
    all<ExportPrediction>(
      db,
      'mv2_predictions',
      'fixture_id,market,registered_at,kickoff_at_registration,model_hash,missing,league,existing,m1,m1_variant,abstain_reason,m3_version:features->>m3_version,m3_registered_at:features->>m3_registered_at,m3_reason:features->>m3_reason,m3_weighted:features->m3_weighted,m3_blend:features->m3_blend,q_version:features->>q_version,q_group:features->q_group,q_probability:features->q_probability,q_reason:features->>q_reason',
    ),
    all<ReportResult>(db, 'mv2_results', 'fixture_id,status,home_goals,away_goals,recorded_at'),
    all<ReportPrice>(db, 'mv2_prices', 'fixture_id,market,observed_at'),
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
  return { fixtures, predictions, results, prices, runs };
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
  phase: Phase = now < FORMAL_START ? 'trial' : 'formal',
) {
  const { latest, eligible, trialStart } = cohort(fixtures, results, phase, now);
  const registered = new Map<string, ExportPrediction>();
  const byFixture = new Map<string, ExportPrediction[]>();
  for (const p of predictions) {
    byFixture.set(p.fixture_id, [...(byFixture.get(p.fixture_id) ?? []), p]);
    if (p.market !== market) continue;
    if (registered.has(p.fixture_id)) throw new Error('Duplicate prediction');
    registered.set(p.fixture_id, p);
  }
  const records = eligible
    .filter((f) => FORMAL_DIVISIONS.includes(f.division) && Date.parse(f.kickoff) <= now)
    .sort((a, b) => a.kickoff.localeCompare(b.kickoff) || a.fixture_id.localeCompare(b.fixture_id))
    .map((f) => {
      const original = registered.get(f.fixture_id);
      // A formal prediction moved across the date boundary must never leak via a trial download.
      const withheld =
        phase === 'trial' &&
        original &&
        Date.parse(original.kickoff_at_registration) >= FORMAL_START;
      const p = withheld ? undefined : original;
      const r = latest.get(f.fixture_id);
      const y = r ? outcome(market, r) : null;
      const exclusionReason = exclusion(f, byFixture.get(f.fixture_id) ?? [], r);
      const missing = p
        ? [...p.missing, ...(p.abstain_reason ? [p.abstain_reason] : [])]
        : [withheld ? 'formal-registration' : 'missed-registration'];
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
    phase,
    trialStart:
      phase === 'trial' && trialStart !== null ? new Date(trialStart).toISOString() : undefined,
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
