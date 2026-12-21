import { M3_VERSION } from '../../server/m3/version';
import { describe, expect, it } from 'vitest';
import { buildShadowReport, type ReportFixture } from '../../server/model-v2/report';

const now = Date.parse('2026-12-20T20:00:00Z');
const fixture = (
  id: string,
  kickoff: string,
  firstSeen = '2026-12-10T00:00:00Z',
): ReportFixture => ({
  fixture_id: id,
  division: 'E0',
  home: `H${id}`,
  away: `A${id}`,
  kickoff,
  kickoff_known: true,
  status: 'scheduled',
  first_seen: firstSeen,
});
const prediction = (id: string, market: string, league: number, existing: number, m1: number) => ({
  fixture_id: id,
  market,
  registered_at: '2026-12-19T15:00:00Z',
  league,
  existing,
  m1,
  m1_variant: 'elo',
  abstain_reason: null,
});
const result = (
  id: string,
  home: number,
  away: number,
  status = 'finished',
  at = '2026-12-20T18:00:00Z',
) => ({
  fixture_id: id,
  status,
  home_goals: status === 'finished' ? home : null,
  away_goals: status === 'finished' ? away : null,
  recorded_at: at,
});

describe('Model 2.0 report', () => {
  it('scores all three models on the same settled matches with the latest result version', () => {
    const report = buildShadowReport(
      [fixture('1', '2026-12-20T15:00:00Z'), fixture('2', '2026-12-20T15:00:00Z')],
      [prediction('1', 'btts', 0.5, 0.6, 0.7), prediction('2', 'btts', 0.5, 0.6, 0.4)],
      [
        result('1', 0, 0, 'finished', '2026-12-20T17:00:00Z'),
        result('1', 1, 1, 'finished', '2026-12-20T19:00:00Z'), // correction
        result('2', 2, 0),
      ],
      [{ started_at: '2026-12-20T19:45:00Z', ok: true, report: null }],
      now,
    );
    const btts = report.markets.find((m) => m.market === 'btts')!;
    expect(btts.settled).toBe(2);
    expect(btts.hitRate).toBe(0.5);
    // Match 1: y=1; match 2: y=0
    expect(btts.models.m1.brier).toBeCloseTo((0.3 ** 2 + 0.4 ** 2) / 2, 12);
    expect(btts.models.existing.brier).toBeCloseTo((0.4 ** 2 + 0.6 ** 2) / 2, 12);
    expect(btts.m1VsExisting).toBeCloseTo((0.09 + 0.16 - 0.16 - 0.36) / 2, 12);
    expect(report.stalled).toBe(false);
  });

  it('counts missed registrations and separates postponed matches', () => {
    const report = buildShadowReport(
      [
        fixture('1', '2026-12-20T15:00:00Z'),
        fixture('2', '2026-12-20T15:00:00Z', '2026-12-20T10:00:00Z'),
        fixture('3', '2026-12-20T15:00:00Z'),
        fixture('4', '2026-12-22T15:00:00Z'),
      ],
      [prediction('4', 'btts', 0.5, 0.5, 0.5)],
      [result('3', 0, 0, 'postponed')],
      [],
      now,
    );
    expect(report.coverage[0]).toMatchObject({
      planned: 2,
      onTime: 0,
      missed: 2,
      lateInRegister: 1,
      upcomingRegistered: 1,
    });
    expect(report.missed.map((m) => m.reason).sort()).toEqual([
      'late-in-register',
      'no-registration',
    ]);
    expect(report.stalled).toBe(true);
  });

  it('leaves abstentions out of the score', () => {
    const report = buildShadowReport(
      [fixture('1', '2026-12-20T15:00:00Z')],
      [{ ...prediction('1', 'over25', 0.5, 0.5, 0.5), abstain_reason: 'short-history' }],
      [result('1', 3, 1)],
      [],
      now,
    );
    expect(report.markets.find((m) => m.market === 'over25')!.settled).toBe(0);
    expect(report.coverage[0].abstained).toBe(1);
  });
});

describe('Model 2.0 control export', async () => {
  const { buildShadowExport } = await import('../../server/model-v2/report');
  // @ts-expect-error The research script is plain JavaScript without type declarations.
  const { evaluateCohort } = await import('../../scripts/model-v2/validation.mjs');
  const { readFileSync } = await import('node:fs');
  const plan = JSON.parse(readFileSync('docs/model-v2/v1/planning.json', 'utf8'));
  const kick = '2027-08-14T14:00:00.000Z';
  const fixtures = ['1', '2', '3', '4'].map((id) => fixture(id, kick));
  const registered = (id: string, kickoffAtRegistration = kick) => ({
    ...prediction(id, 'btts', 0.5, 0.55, 0.6),
    registered_at: '2027-08-13T14:05:00.000Z',
    kickoff_at_registration: kickoffAtRegistration,
    model_hash: plan.modelHash,
    missing: [],
  });
  it('produces records the validation script accepts, including missed and excluded matches', () => {
    const data = buildShadowExport(
      'btts',
      fixtures,
      [registered('1'), registered('3', '2027-08-13T19:00:00.000Z')],
      [result('1', 1, 1), result('2', 0, 0), result('3', 2, 1), result('4', 0, 0, 'postponed')],
      plan.modelHash,
      Date.parse('2027-08-20T00:00:00Z'),
    );
    expect(
      data.records.map((r) => [r.eventKey, r.exclusionReason ?? null, r.asOf !== null]),
    ).toEqual([
      ['1', null, true],
      ['2', null, false],
      ['3', 'rescheduled', true],
      ['4', 'rescheduled', false],
    ]);
    const checked = evaluateCohort(data.records, 'btts', plan, data.review);
    expect(checked.missed).toBe(1);
    expect(checked.completed).toBe(false);
  });
});

it('leaves matches out whose registration window closed before the trial started', () => {
  const report = buildShadowReport(
    [
      fixture('old', '2026-12-13T15:00:00Z', '2026-12-13T15:00:00Z'),
      fixture('new', '2026-12-15T15:00:00Z', '2026-12-13T15:00:00Z'),
    ],
    [],
    [],
    [],
    Date.parse('2026-12-16T00:00:00Z'),
  );
  expect(report.trialStart).toBe('2026-12-13T15:00:00.000Z');
  expect(report.coverage[0]).toMatchObject({ planned: 1, missed: 1, lateInRegister: 0 });
});

it('compares only prospective Over 1.5 pairs on the latest eligible results', () => {
  const kickoff = '2026-12-20T15:00:00Z';
  const ids = ['a', 'b', 'waiting', 'moved', 'late', 'missing', 'old', 'cancelled'];
  const fixtures = ids.map((id) => ({
    ...fixture(id, id === 'moved' ? '2026-12-21T15:00:00Z' : kickoff),
    division: id === 'b' ? 'SP1' : 'E0',
  }));
  const pairs = ids.map((id) => ({
    ...prediction(id, 'over25', 0.4, 0.4, 0.4),
    kickoff_at_registration: kickoff,
    m3_version: id === 'old' ? null : M3_VERSION,
    m3_registered_at: id === 'late' ? kickoff : '2026-12-19T15:01:00Z',
    m3_weighted: 0.8,
    m3_blend: id === 'missing' ? null : 0.6,
  }));
  const results = [
    result('a', 1, 0),
    result('a', 2, 0, 'finished', '2026-12-20T19:00:00Z'),
    result('b', 0, 1),
    result('cancelled', 0, 0, 'cancelled'),
  ];
  const enriched = pairs.map((p) => ({
    ...p,
    q_version: p.fixture_id === 'b' ? null : 'over15-shots-opponents-v1',
    q_probability: 0.7,
    q_group: 5,
  }));
  const comparison = buildShadowReport(fixtures, enriched, results, [], now);
  const report = comparison.m3!;
  expect(comparison.quality?.all).toMatchObject({
    settled: 1,
    observed: 1,
    pending: 1,
    excluded: 3,
    abstained: 1,
    pro: 0.6,
    candidate: 0.7,
  });
  expect(comparison.quality?.weak.proBrier).toBeCloseTo(0.16);
  expect(comparison.quality?.dependent.candidateBrier).toBeCloseTo(0.09);
  expect(comparison.quality?.weak8.settled).toBe(0);
  expect(
    buildShadowReport(fixtures, enriched, results, [], Date.parse('2027-07-01')).quality,
  ).toBeUndefined();
  expect(report).toMatchObject({
    registered: 3,
    pending: 1,
    settled: 2,
    excluded: 3,
    abstained: 1,
    observed: 0.5,
    weighted: 0.8,
    blend: 0.6,
  });
  expect(report.weightedBrier).toBeCloseTo(0.34);
  expect(report.blendBrier).toBeCloseTo(0.26);
  expect(report.byDivision.map((d) => [d.division, d.observed])).toEqual([
    ['E0', 1],
    ['SP1', 0],
  ]);
  expect(buildShadowReport(fixtures, pairs, [], [], now).m3?.blendBrier).toBeNull();
  expect(
    buildShadowReport(fixtures, pairs, results, [], Date.parse('2027-07-01')).m3,
  ).toBeUndefined();
});
