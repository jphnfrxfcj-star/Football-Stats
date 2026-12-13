import { describe, expect, it } from 'vitest';

const modulePath = '../../scripts/model-v2/validation.mjs';

describe('prospective validation decision', () => {
  it('accepts predictions inside the inclusive 24-hour window with a 15-minute tolerance', async () => {
    const { inWindow } = await import(modulePath);
    const kickoff = '2026-10-10T12:00:00.000Z';

    expect(inWindow('2026-10-09T12:15:00.000Z', kickoff)).toBe(true);
    expect(inWindow('2026-10-09T12:00:00.000Z', kickoff)).toBe(true);
    expect(inWindow('2026-10-09T11:45:00.000Z', kickoff)).toBe(true);
  });

  it('rejects predictions outside the window or with invalid timestamps', async () => {
    const { inWindow } = await import(modulePath);
    const kickoff = '2026-10-10T12:00:00.000Z';

    expect(inWindow('2026-10-09T12:15:00.001Z', kickoff)).toBe(false);
    expect(inWindow('2026-10-09T11:44:59.999Z', kickoff)).toBe(false);
    expect(inWindow('not-a-time', kickoff)).toBe(false);
    expect(inWindow('2026-10-09T12:00:00.000Z', 'invalid')).toBe(false);
  });

  it('returns candidate when all evidence meets the acceptance criteria, including equality', async () => {
    const { decide } = await import(modulePath);
    expect(
      decide({
        completed: true,
        criticalRegression: false,
        weeks: 20,
        requiredWeeks: 20,
        n: 500,
        requiredN: 500,
        coverage: { v2: 0.9, league: 0.9, minimum: 0.9 },
        logLoss: { v2: 0.5, league: 0.5, minimum: 0.5 },
        intervals: { league: [-0.02, -0.001], minimum: [-0.03, -0.01] },
      }),
    ).toBe('candidate');
  });

  it('holds when either paired confidence interval reaches zero', async () => {
    const { decide } = await import(modulePath);
    const base = decisionInput();

    expect(decide({ ...base, intervals: { ...base.intervals, league: [-0.02, 0] } })).toBe('hold');
    expect(decide({ ...base, intervals: { ...base.intervals, minimum: [0, 0] } })).toBe('hold');
  });

  it('holds when measurement duration or sample size is below the required minimum', async () => {
    const { decide } = await import(modulePath);
    const base = decisionInput();

    expect(decide({ ...base, weeks: base.requiredWeeks - 1 })).toBe('hold');
    expect(decide({ ...base, n: base.requiredN - 1 })).toBe('hold');
  });

  it('holds when coverage or log loss regresses against either reference', async () => {
    const { decide } = await import(modulePath);
    const base = decisionInput();

    expect(decide({ ...base, coverage: { ...base.coverage, v2: 0.88 } })).toBe('hold');
    expect(decide({ ...base, coverage: { ...base.coverage, v2: 0.89, league: 0.9 } })).toBe('hold');
    expect(decide({ ...base, logLoss: { ...base.logLoss, v2: 0.51 } })).toBe('hold');
    expect(decide({ ...base, logLoss: { ...base.logLoss, v2: 0.49, minimum: 0.48 } })).toBe('hold');
  });

  it('holds for incomplete measurement, critical regressions and non-finite evidence', async () => {
    const { decide } = await import(modulePath);
    const base = decisionInput();

    expect(decide({ ...base, completed: false })).toBe('hold');
    expect(decide({ ...base, criticalRegression: true })).toBe('hold');
    expect(decide({ ...base, n: Number.NaN })).toBe('hold');
    expect(decide({ ...base, coverage: { ...base.coverage, v2: Number.NaN } })).toBe('hold');
    expect(decide({ ...base, logLoss: { ...base.logLoss, v2: Number.NaN } })).toBe('hold');
    expect(decide({ ...base, intervals: { ...base.intervals, league: [Number.NaN, -0.01] } })).toBe(
      'hold',
    );
  });
});

function decisionInput() {
  return {
    completed: true,
    criticalRegression: false,
    weeks: 20,
    requiredWeeks: 20,
    n: 500,
    requiredN: 500,
    coverage: { v2: 0.9, league: 0.89, minimum: 0.88 },
    logLoss: { v2: 0.49, league: 0.5, minimum: 0.51 },
    intervals: { league: [-0.02, -0.001], minimum: [-0.03, -0.01] },
  };
}

describe('prospective cohort', () => {
  const plan = {
    modelHash: 'frozen',
    design: { divisions: ['SP1', 'E0'] },
    markets: { btts: { pooled: { required: { activeWeeks: 2, expectedMatches: 2 } } } },
  };
  const row = {
    market: 'btts',
    division: 'SP1',
    modelHash: 'frozen',
    eventKey: 'a',
    kickoffUtc: '2027-08-03T14:00:00.000Z',
    asOf: '2027-08-02T14:00:00.000Z',
    y: 1,
    v2: 0.8,
    minimum: 0.6,
    league: 0.5,
    missing: [],
  };
  const second = {
    ...row,
    eventKey: 'b',
    kickoffUtc: '2027-08-10T14:00:00.000Z',
    asOf: '2027-08-09T14:00:00.000Z',
  };
  const review = {
    closedAt: '2034-07-08T00:00:00.000Z',
    criticalRegression: false,
    registerVerified: true,
    expectedEvents: 2,
  };
  const now = Date.parse(review.closedAt);
  it('requires a verified full register, actual end date and scores on the same fixtures', async () => {
    const { evaluateCohort } = await import(modulePath);
    const rows = [row, second];
    const result = evaluateCohort(rows, 'btts', plan, review, now);
    expect(result.decision).toBe('candidate');
    expect(result.overall.results.v2.brier).toBeCloseTo(0.04);
    expect(evaluateCohort([...rows].reverse(), 'btts', plan, review, now)).toEqual(result);
    expect(evaluateCohort(rows, 'btts', plan, review, now - 1).decision).toBe('hold');
    expect(evaluateCohort(rows, 'btts', plan, { ...review, expectedEvents: 3 }, now).decision).toBe(
      'hold',
    );
  });
  it('counts missed appointments and model-specific abstentions separately from cancelled games', async () => {
    const { evaluateCohort } = await import(modulePath);
    const rows = [
      row,
      second,
      {
        ...row,
        eventKey: 'c',
        asOf: null,
        v2: null,
        minimum: null,
        league: null,
        missing: ['missed'],
      },
      { ...row, eventKey: 'd', v2: null, missing: ['gap'] },
      { ...row, eventKey: 'e', exclusionReason: 'cancelled', y: null },
    ];
    const result = evaluateCohort(rows, 'btts', plan, { ...review, expectedEvents: 5 }, now);
    expect(result).toMatchObject({
      decision: 'hold',
      completed: true,
      missed: 1,
      excluded: { cancelled: 1 },
      overall: { n: 2, total: 4, coverage: { v2: 0.5, minimum: 0.75 } },
      byMissing: { gap: { total: 1 } },
      byDivision: { E0: { total: 0 } },
    });
  });
  it('rejects duplicate events, late predictions, other versions and out-of-scope fixtures', async () => {
    const { evaluateCohort } = await import(modulePath);
    for (const change of [
      { eventKey: 'a' },
      { modelHash: 'other' },
      { asOf: row.asOf },
      { division: 'D1' },
      { v2: 1.2 },
      { v2: null },
      { market: 'over25' },
      { kickoffUtc: '2027-02-29T14:00:00Z' },
    ]) {
      expect(() =>
        evaluateCohort([row, { ...second, ...change }], 'btts', plan, review, now),
      ).toThrow();
    }
  });
});
