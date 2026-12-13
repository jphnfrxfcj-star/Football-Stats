import { describe, expect, it } from 'vitest';
import {
  buildShadowExport,
  buildShadowReport,
  type ExportPrediction,
  type ReportFixture,
  type ReportResult,
} from '../../server/model-v2/report';
import { MODEL_HASH } from '../../server/model-v2/features';

const trialNow = Date.parse('2026-12-16T18:00:00Z');
const start = Date.parse('2027-07-01T00:00:00Z');
const close = Date.parse('2034-07-08T00:00:00Z');
function fixture(id: string, kickoff = '2026-12-15T12:00:00Z'): ReportFixture {
  return {
    fixture_id: id,
    home: 'A',
    away: 'B',
    division: 'SP1',
    kickoff,
    kickoff_known: true,
    first_seen: '2026-12-13T12:00:00Z',
    status: 'finished',
  };
}
function predict(f: ReportFixture, market = 'btts'): ExportPrediction {
  return {
    fixture_id: f.fixture_id,
    market,
    model_hash: MODEL_HASH,
    missing: [],
    registered_at: new Date(Date.parse(f.kickoff) - 86400000).toISOString(),
    kickoff_at_registration: f.kickoff,
    league: 0.51,
    existing: 0.52,
    m1: 0.53,
    m1_variant: 'core',
    abstain_reason: null,
  };
}
function result(f: ReportFixture): ReportResult {
  return {
    fixture_id: f.fixture_id,
    home_goals: 2,
    away_goals: 1,
    status: 'finished',
    recorded_at: new Date(Date.parse(f.kickoff) + 7200000).toISOString(),
  };
}

describe('Model 2.0 trial and formal populations', () => {
  it('uses the last possible registration time for trial eligibility, including the exact boundary', () => {
    const fixtures = [
      fixture('before', '2026-12-14T11:44:59.999Z'),
      fixture('boundary', '2026-12-14T11:45:00Z'),
      fixture('future', '2026-12-18T12:00:00Z'),
    ];
    const report = buildShadowReport(fixtures, [], fixtures.map(result), [], trialNow);
    expect(report).toMatchObject({
      phase: 'trial',
      scoresHidden: false,
      coverage: [{ planned: 1, missed: 1 }],
    });
    const trial = buildShadowExport(
      'btts',
      fixtures,
      [],
      fixtures.map(result),
      MODEL_HASH,
      trialNow,
      'trial',
    );
    expect(trial.records.map((r) => r.eventKey)).toEqual(['boundary']);
  });

  it('keeps moved and cancelled matches out of both scores and coverage even with a final score', () => {
    const moved = fixture('moved');
    const cancelled = { ...fixture('cancelled'), status: 'cancelled' };
    const played = fixture('played');
    const fixtures = [{ ...moved, kickoff: '2026-12-16T12:00:00Z' }, cancelled, played];
    const predictions = [predict(moved), predict(cancelled), predict(played)];
    const results = fixtures.map(result);
    const report = buildShadowReport(fixtures, predictions, results, [], trialNow);
    expect(report.coverage[0]).toMatchObject({ planned: 1, onTime: 1, settled: 1, excluded: 2 });
    expect(report.markets.find((m) => m.market === 'btts')?.settled).toBe(1);
    const data = buildShadowExport(
      'btts',
      fixtures,
      predictions,
      results,
      MODEL_HASH,
      trialNow,
      'trial',
    );
    expect(data.records).toMatchObject([
      { eventKey: 'cancelled', y: null, exclusionReason: 'cancelled' },
      { eventKey: 'played', y: 1 },
      { eventKey: 'moved', y: null, exclusionReason: 'rescheduled' },
    ]);
  });

  it('keeps the trial and formal exports disjoint and freezes results at closure', () => {
    const first = fixture('first', new Date(start).toISOString());
    const fixtures = [
      fixture('trial', '2027-06-30T23:59:59Z'),
      first,
      fixture('last', '2034-06-30T23:59:59Z'),
      fixture('outside', '2034-07-01T00:00:00Z'),
      { ...first, fixture_id: 'other', division: 'D1' },
    ];
    const results = [
      ...fixtures.map(result),
      { ...result(first), away_goals: 0, recorded_at: new Date(close + 1).toISOString() },
    ];
    const at = (phase: 'trial' | 'formal') =>
      buildShadowExport(
        'btts',
        fixtures,
        fixtures.map((f) => predict(f)),
        results,
        MODEL_HASH,
        close + 1000,
        phase,
      );
    expect(at('trial').records.map((r) => r.eventKey)).toEqual(['trial']);
    expect(at('formal').records.map((r) => [r.eventKey, r.y])).toEqual([
      ['first', 1],
      ['last', 1],
    ]);
  });

  it('keeps formal scores out of the report while providing operational coverage', () => {
    const f = fixture('first', new Date(start).toISOString());
    const report = (time: number) => buildShadowReport([f], [predict(f)], [result(f)], [], time);
    expect(report(start - 1).phase).toBe('trial');
    expect(report(start).phase).toBe('formal');
    expect(report(close - 1).phase).toBe('formal');
    expect(report(close).phase).toBe('closed');
    for (const data of [report(close - 1), report(close)]) {
      expect(data.scoresHidden).toBe(true);
      expect(data.coverage[0].settled).toBe(1);
      for (const market of data.markets) {
        expect(market).toMatchObject({ hitRate: null, m1VsLeague: null, m1VsExisting: null });
        for (const model of Object.values(market.models))
          expect(model).toEqual({ brier: null, logLoss: null });
      }
    }
  });

  it('measures price age at registration per market and counts unknown kickoffs per fixture', () => {
    const f = fixture('priced');
    const missing = { ...fixture('unknown'), kickoff_known: false };
    const predictions = [predict(f), predict(f, 'over25')];
    const prices = ['11:53', '11:45'].map((t) => ({
      fixture_id: f.fixture_id,
      market: 'btts',
      observed_at: '2026-12-14T' + t + ':00Z',
    }));
    const data = buildShadowReport(
      [f, missing],
      predictions,
      [result(f), result(missing)],
      [],
      trialNow,
      prices,
    );
    expect(data.coverage[0]).toMatchObject({
      unknownKickoffs: 1,
      coreFallbacks: 2,
      missingPrices: 1,
      oldestPriceMinutes: 7,
    });
  });
});

it('withholds formal probabilities when the kickoff moves into the trial', () => {
  const original = fixture('moved', '2027-07-01T10:00:00Z');
  const earlier = { ...original, kickoff: '2027-06-30T20:00:00Z' };
  const data = buildShadowExport(
    'btts',
    [earlier],
    [predict(original)],
    [result(earlier)],
    MODEL_HASH,
    start + 86400000,
    'trial',
  );
  expect(data.records[0]).toMatchObject({
    exclusionReason: 'rescheduled',
    asOf: null,
    v2: null,
    minimum: null,
    league: null,
    y: null,
  });
});
