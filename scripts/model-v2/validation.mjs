import { metrics } from './evaluate.mjs';
import { weeklyInterval } from './weekly-interval.mjs';

const day = 86_400_000;
const references = ['league', 'minimum'];
const models = ['v2', ...references];
const probability = (p) => Number.isFinite(p) && p >= 0 && p <= 1;
const positive = (n) => Number.isSafeInteger(n) && n > 0;
const utc = (value) => {
  if (typeof value !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z$/.test(value))
    return NaN;
  const time = Date.parse(value);
  const canonical = value.includes('.') ? value : value.slice(0, -1) + '.000Z';
  return Number.isFinite(time) && new Date(time).toISOString() === canonical ? time : NaN;
};

export function inWindow(asOf, kickoffUtc) {
  return Math.abs(utc(kickoffUtc) - utc(asOf) - day) <= 15 * 60_000;
}

// A candidate still requires the owner's decision. Missing evidence always holds.
export function decide({
  completed,
  criticalRegression,
  weeks,
  requiredWeeks,
  n,
  requiredN,
  coverage,
  logLoss,
  intervals,
}) {
  if (
    completed !== true ||
    criticalRegression !== false ||
    ![weeks, requiredWeeks, n, requiredN].every(positive) ||
    weeks < requiredWeeks ||
    n < requiredN
  )
    return 'hold';
  if (
    !models.every(
      (k) =>
        probability(coverage?.[k]) &&
        coverage[k] > 0 &&
        Number.isFinite(logLoss?.[k]) &&
        logLoss[k] >= 0,
    )
  )
    return 'hold';
  const passes = references.every((k) => {
    const bounds = intervals?.[k];
    return (
      Array.isArray(bounds) &&
      bounds.length === 2 &&
      bounds.every(Number.isFinite) &&
      bounds[0] >= -1 &&
      bounds[0] <= bounds[1] &&
      bounds[1] < 0 &&
      coverage.v2 >= coverage[k] &&
      logLoss.v2 <= logLoss[k]
    );
  });
  return passes ? 'candidate' : 'hold';
}

function scores(rows) {
  return Object.fromEntries(
    models.map((k) => [k, metrics(rows.map((r) => ({ p: r[k], y: r.y })))]),
  );
}

export function pairedReport(rows) {
  const common = rows.filter((r) => models.every((k) => probability(r[k])));
  const coverage = Object.fromEntries(
    models.map((k) => [
      k,
      rows.length ? rows.filter((r) => probability(r[k])).length / rows.length : null,
    ]),
  );
  const results = scores(common);
  const weeks = new Set(common.map((r) => Math.floor((Date.parse(r.date) / day + 3) / 7))).size;
  const intervals = Object.fromEntries(
    references.map((k) => [
      k,
      weeks > 1
        ? weeklyInterval(
            common,
            (r) => r.v2,
            (r) => r[k],
          )
        : null,
    ]),
  );
  return {
    total: rows.length,
    n: common.length,
    weeks,
    coverage,
    results,
    logLoss: Object.fromEntries(models.map((k) => [k, results[k].logLoss])),
    intervals,
  };
}

// One audited export per market. Missing appointments are explicit rows so
// that dropping a prediction cannot improve reported coverage.
export function evaluateCohort(records, market, plan, review, now = Date.now()) {
  return evaluate(records, market, plan, review, now, null);
}

// Technical data can never qualify for a formal decision, even with a signed review.
export function evaluateTrial(records, market, plan, trialStart, now = Date.now()) {
  const start = utc(trialStart);
  if (records.length && (!Number.isFinite(start) || start >= Date.parse('2027-07-01')))
    throw new Error('Invalid trial start');
  return evaluate(records, market, plan, {}, now, start);
}

function evaluate(records, market, plan, review, now, trialStart) {
  const design = plan.markets[market];
  if (!design || !['btts', 'over25'].includes(market)) throw new Error('Unsupported market');
  const rows = [],
    seen = new Set(),
    excluded = new Map();
  for (const r of records) {
    if (
      r.market !== market ||
      r.modelHash !== plan.modelHash ||
      !plan.design.divisions.includes(r.division)
    )
      throw new Error('Wrong cohort or model');
    if (typeof r.eventKey !== 'string' || !r.eventKey.trim() || seen.has(r.eventKey))
      throw new Error('Invalid or duplicate event');
    seen.add(r.eventKey);
    const kickoff = utc(r.kickoffUtc);
    if (
      !Number.isFinite(kickoff) ||
      (trialStart === null
        ? kickoff < Date.parse('2027-07-01') || kickoff >= Date.parse('2034-07-01')
        : kickoff - day + 15 * 60_000 < trialStart ||
          kickoff >= Date.parse('2027-07-01') ||
          kickoff > now)
    )
      throw new Error('Kickoff outside cohort');
    if (r.exclusionReason != null) {
      if (!['rescheduled', 'cancelled', 'unsettled'].includes(r.exclusionReason) || r.y !== null)
        throw new Error('Invalid exclusion');
      excluded.set(r.exclusionReason, (excluded.get(r.exclusionReason) ?? 0) + 1);
      continue;
    }
    if (r.y !== 0 && r.y !== 1) throw new Error('Expected binary result');
    if (!models.every((k) => r[k] === null || probability(r[k])))
      throw new Error('Invalid probability');
    const missed = r.asOf === null;
    if (missed ? models.some((k) => r[k] !== null) : !inWindow(r.asOf, r.kickoffUtc))
      throw new Error('Invalid prediction time');
    if (!Array.isArray(r.missing) || r.missing.some((k) => typeof k !== 'string' || !k.trim()))
      throw new Error('Expected missing feature list');
    if (models.some((k) => r[k] === null) && !r.missing.length)
      throw new Error('Missing abstention reason');
    rows.push({ ...r, date: r.kickoffUtc.slice(0, 10), missed });
  }
  rows.sort((a, b) => a.date.localeCompare(b.date) || a.eventKey.localeCompare(b.eventKey));
  const overall = pairedReport(rows);
  const { activeWeeks: requiredWeeks, expectedMatches: requiredN } = design.pooled.required;
  const completed =
    trialStart === null &&
    utc(review.closedAt) >= Date.parse('2034-07-08') &&
    utc(review.closedAt) <= now &&
    review.registerVerified === true &&
    review.expectedEvents === records.length;
  const decision = decide({
    ...overall,
    completed,
    requiredWeeks,
    requiredN,
    criticalRegression: review.criticalRegression,
  });
  const byDivision = Object.fromEntries(
    plan.design.divisions.map((d) => [d, pairedReport(rows.filter((r) => r.division === d))]),
  );
  const byMissing = Object.fromEntries(
    [...new Set(rows.flatMap((r) => r.missing))]
      .sort()
      .map((k) => [k, pairedReport(rows.filter((r) => r.missing.includes(k)))]),
  );
  return {
    market,
    modelHash: plan.modelHash,
    decision,
    completed,
    requiredWeeks,
    requiredN,
    excluded: Object.fromEntries(excluded),
    missed: rows.filter((r) => r.missed).length,
    overall,
    byDivision,
    byMissing,
  };
}
