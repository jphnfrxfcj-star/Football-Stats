import {
  divisions,
  extraDivisions,
  fixtureDivision,
  type Division,
} from '../../src/domain/competitions';
import type { Fixture } from '../../src/domain/models';
import type { OddsQuote } from '../../src/domain/spotlight';
import { MODEL_HASH, shadowPredictions, verifiedArtifact, type ShadowPrediction } from './features';

/** Registration happens once, 24 hours before the kickoff known at that moment (±15 min). */
export const LEAD_MS = 24 * 3600_000;
export const TOLERANCE_MS = 15 * 60_000;
/** M1 history starts in 2022/23 (decision.md). */
export const HISTORY_FROM = 2022;

export interface RegisterRow {
  fixture_id: string;
  division: Division;
  season: number;
  home: string;
  away: string;
  kickoff: string;
  kickoff_known: boolean;
  status: string;
  last_seen: string;
}
export interface PredictionRow {
  fixture_id: string;
  market: string;
  registered_at: string;
  kickoff_at_registration: string;
  model_hash: string;
  input_hash: string;
  history_until: string | null;
  league: number | null;
  weighted: number | null;
  poisson: number | null;
  existing: number | null;
  m1: number | null;
  m1_variant: string | null;
  missing: string[];
  abstain_reason: string | null;
  features: Record<string, number | string | null>;
}
export interface PriceRow {
  fixture_id: string;
  market: string;
  bookmaker: string;
  decimal_odds: number;
  observed_at: string;
  quoted_at: string | null;
  event_id: string | null;
  outcome_id: string | null;
}
export interface ResultRow {
  fixture_id: string;
  status: string;
  home_goals: number | null;
  away_goals: number | null;
  source: string;
}

/** Storage boundary. Every insert must ignore rows that already exist. */
export interface ShadowStore {
  /** Whether the register has a match that starts between these two moments. */
  startsBetween?(from: number, to: number): Promise<boolean>;
  upsertRegister(rows: RegisterRow[]): Promise<void>;
  registeredPredictions(fixtureIds: string[]): Promise<Set<string>>;
  insertPredictions(rows: PredictionRow[]): Promise<void>;
  insertPrices(rows: PriceRow[]): Promise<void>;
  insertResults(rows: ResultRow[], startedAt: string): Promise<void>;
  logRun(startedAt: string, ok: boolean, report: unknown): Promise<void>;
}

export interface ShadowSources {
  /** Fixtures whose local source date is `date`, as the app currently sees them. */
  fixtures(date: string): Promise<Fixture[]>;
  /** League history since `from` including the merged current season. */
  history(division: Division, from: number): Promise<Fixture[]>;
  /** Pre-match bookmaker prices for one fixture. */
  prices(fixture: Fixture): Promise<OddsQuote[]>;
}

const seasonOf = (f: Fixture) => Number(/^free-fixture-(\d{4})-/.exec(f.id)?.[1] ?? 0);
const utcDay = (t: number) => new Date(t).toISOString().slice(0, 10);

export function dueForRegistration(f: Fixture, now: number) {
  return (
    f.status === 'scheduled' &&
    f.kickoffKnown !== false &&
    Math.abs(Date.parse(f.kickoff) - LEAD_MS - now) <= TOLERANCE_MS
  );
}

export async function runShadow(
  sources: ShadowSources,
  store: ShadowStore,
  now = Date.now(),
  parallel?: (history: Fixture[], target: Fixture) => PredictionRow['features'],
) {
  const startedAt = new Date(now).toISOString();
  const report = {
    seen: 0,
    due: 0,
    registered: 0,
    alreadyRegistered: 0,
    abstained: 0,
    prices: 0,
    results: 0,
    errors: [] as string[],
  };
  try {
    verifiedArtifact();
    // Local source dates from three days back (results) to two days ahead (registration).
    // The register already knows tomorrow's kickoffs. Three of four runs only have to look
    // when a match reaches its registration moment; every hour all days are read again.
    const quarter = Math.floor((now % 86400_000) / (15 * 60_000));
    const whole = quarter % 4 === 0;
    const starting =
      whole ||
      !store.startsBetween ||
      (await store.startsBetween(now + LEAD_MS - 45 * 60_000, now + LEAD_MS + 45 * 60_000));
    const offsets =
      whole || !store.startsBetween ? [-3, -2, -1, 0, 1, 2] : starting ? [0, 1, 2] : [];
    const dates = offsets.map((i) => utcDay(now + i * 86400_000));
    const seen = new Map<string, Fixture>();
    for (const date of dates)
      for (const f of await sources.fixtures(date))
        if (f.id.startsWith('free-fixture-') && !extraDivisions.includes(fixtureDivision(f)))
          seen.set(f.id, f);
    const fixtures = [...seen.values()];
    report.seen = fixtures.length;
    if (fixtures.length)
      await store.upsertRegister(
        fixtures.map((f) => ({
          fixture_id: f.id,
          division: fixtureDivision(f),
          season: seasonOf(f),
          home: f.home.name,
          away: f.away.name,
          kickoff: f.kickoff,
          kickoff_known: f.kickoffKnown !== false,
          status: f.status,
          last_seen: startedAt,
        })),
      );

    const due = fixtures.filter((f) => dueForRegistration(f, now));
    report.due = due.length;
    const done = await store.registeredPredictions(due.map((f) => f.id));
    const pending = due.filter((f) => !done.has(f.id));
    report.alreadyRegistered = due.length - pending.length;
    for (const division of divisions) {
      const targets = pending.filter((f) => fixtureDivision(f) === division);
      if (!targets.length) continue;
      let predictions: ShadowPrediction[];
      let history: Fixture[];
      try {
        history = await sources.history(division, HISTORY_FROM);
        predictions = shadowPredictions(history, targets, startedAt);
      } catch (error) {
        // Never fill in later: a failed window is reported as missed on the dashboard.
        report.errors.push(`${division}: ${(error as Error).message}`);
        continue;
      }
      const byId = new Map(targets.map((f) => [f.id, f]));
      await store.insertPredictions(
        predictions.map((p) => ({
          fixture_id: p.fixtureId,
          market: p.market,
          registered_at: startedAt,
          kickoff_at_registration: byId.get(p.fixtureId)!.kickoff,
          model_hash: MODEL_HASH,
          input_hash: p.inputHash,
          history_until: p.historyUntil,
          league: p.league,
          weighted: p.weighted,
          poisson: p.poisson,
          existing: p.existing,
          m1: p.m1,
          m1_variant: p.m1Variant,
          missing: p.missing,
          abstain_reason: p.abstainReason,
          // One append-only envelope per fixture. M1 input_hash covers only
          // its original features, never the independent m3_* fields.
          features:
            parallel && p.market === 'over25'
              ? { ...p.features, ...parallel(history, byId.get(p.fixtureId)!) }
              : p.features,
        })),
      );
      report.registered += predictions.length;
      report.abstained += predictions.filter((p) => p.abstainReason).length;
      for (const target of targets) {
        try {
          const quotes = (await sources.prices(target)).filter(
            (q) => q.market === 'btts' || q.market === 'over25',
          );
          await store.insertPrices(
            quotes.map((q) => ({
              fixture_id: target.id,
              market: q.market,
              bookmaker: q.bookmaker,
              decimal_odds: q.decimal,
              // The real observation time; a cache hit never refreshes it.
              observed_at: q.observedAt ?? startedAt,
              quoted_at: q.updatedAt,
              event_id: q.eventId ?? null,
              outcome_id: q.outcomeId ?? null,
            })),
          );
          report.prices += quotes.length;
        } catch (error) {
          report.errors.push(`prices ${target.id}: ${(error as Error).message}`);
        }
      }
    }

    // One older source day per quarter hour from 00:00 to 06:45 UTC.
    // Reconcile only registered fixtures, without delaying registration or creating
    // old fixtures. A fresh observation in the main window always takes precedence.
    const slot = Math.floor((now % 86400_000) / (15 * 60_000));
    if (slot < 28) {
      const date = utcDay(now - (4 + slot) * 86400_000);
      try {
        for (const f of await sources.fixtures(date))
          if (f.id.startsWith('free-fixture-') && !seen.has(f.id)) seen.set(f.id, f);
      } catch (error) {
        report.errors.push(`results ${date}: ${(error as Error).message}`);
      }
    }
    const outcomes = [...seen.values()].filter(
      (f) =>
        (f.status === 'finished' && f.homeGoals !== null && f.awayGoals !== null) ||
        f.status === 'postponed' ||
        f.status === 'cancelled',
    );
    await store.insertResults(
      outcomes.map((f) => ({
        fixture_id: f.id,
        status: f.status,
        home_goals: f.status === 'finished' ? f.homeGoals : null,
        away_goals: f.status === 'finished' ? f.awayGoals : null,
        source: f.provenance?.fields.score ?? 'free-football',
      })),
      startedAt,
    );
    report.results = outcomes.length;
    await store.logRun(startedAt, report.errors.length === 0, report);
    return report;
  } catch (error) {
    report.errors.push((error as Error).message);
    await store.logRun(startedAt, false, report).catch(() => undefined);
    throw error;
  }
}
