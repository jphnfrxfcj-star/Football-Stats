const maxAgeMs = 15 * 60_000;
const maxVisits = 50_000;

const compareId = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const validProbability = (value) => Number.isFinite(value) && value >= 0 && value <= 1;

function latestPrice(quotes, kind, now) {
  if (!quotes.length) return { quote: null, reason: 'missing-price' };
  if (kind !== 'feed') return { quote: null, reason: 'snapshot-price' };
  const feedQuotes = quotes.filter((quote) => quote.kind !== 'snapshot');
  if (!feedQuotes.length) return { quote: null, reason: 'snapshot-price' };
  const observations = feedQuotes
    .map((quote) => ({ quote, time: Date.parse(quote.observedAt) }))
    .filter(({ time }) => Number.isFinite(time));
  const applicable = observations.filter(({ time }) => time <= now).sort((a, b) => b.time - a.time);
  const latest = applicable[0];
  if (!latest) {
    return {
      quote: null,
      reason: observations.length ? 'future-price' : 'unknown-price-time',
    };
  }
  if (now - latest.time > maxAgeMs) return { quote: null, reason: 'stale-price' };
  if (
    applicable.some(
      ({ quote, time }) => time === latest.time && quote.decimal !== latest.quote.decimal,
    )
  )
    return { quote: null, reason: 'conflicting-price' };
  return { quote: latest.quote, reason: null };
}

function fixtureReason(data, now) {
  const { fixture } = data;
  if (fixture.status !== 'scheduled') return 'not-scheduled';
  if (fixture.kickoffKnown === false || !Number.isFinite(Date.parse(fixture.kickoff)))
    return 'unknown-kickoff';
  if (Date.parse(fixture.kickoff) <= now) return 'started';
  if (
    [data.availability, fixture.availability].some((a) => ['partial', 'stale'].includes(a?.status))
  )
    return 'unavailable-history';
  return null;
}

function historyState(data, market, window, now, before, occurrence) {
  const cutoff = new Date(now).toISOString();
  const teams = ['home', 'away'].map((side) => {
    const team = data.fixture[side].id;
    const history = side === 'home' ? data.homeHistory : data.awayHistory;
    return before(history, cutoff)
      .filter((fixture) => fixture.home.id === team || fixture.away.id === team)
      .slice(0, Math.max(window, 20))
      .map((fixture) => occurrence(fixture, team, market));
  });
  const historicalReason = teams.some((results) => results.length < window)
    ? 'short-history'
    : teams.some((results) => results.slice(0, window).includes(null))
      ? 'missing-history-label'
      : 'historical-threshold';
  const modelReason = teams.some((results) => results.length < 20)
    ? 'short-model-history'
    : teams.some((results) => results.slice(0, 20).includes(null))
      ? 'missing-model-history-label'
      : null;
  return { historicalReason, modelReason };
}

function searchPaths(legs, { minOdd, maxOdd, maxLegs }, collect = false) {
  const found = [];
  const stats = {
    visited: 0,
    cutOff: 0,
    overMaxOdd: 0,
    conflicting: 0,
    found: 0,
    limit: maxVisits,
  };
  function visit(start, picked, decimal) {
    stats.visited++;
    if (picked.length >= 2 && decimal >= minOdd) {
      stats.found++;
      if (collect) found.push({ legs: picked, decimal });
    }
    if (picked.length === maxLegs) return;
    for (let index = start; index < legs.length; index++) {
      const leg = legs[index];
      const next = decimal * leg.quote.decimal;
      const { fixture } = leg.selection;
      if (next > maxOdd) {
        stats.overMaxOdd++;
        continue;
      }
      if (
        picked.some(
          ({ selection: { fixture: other } }) =>
            other.id === fixture.id ||
            [other.home.id, other.away.id].some(
              (id) => id === fixture.home.id || id === fixture.away.id,
            ),
        )
      ) {
        stats.conflicting++;
        continue;
      }
      // Count the viable roots of unvisited subtrees once the visit budget runs out.
      if (stats.visited >= maxVisits) {
        stats.cutOff++;
        continue;
      }
      visit(index + 1, [...picked, leg], next);
    }
  }
  visit(0, [], 1);
  return { found, stats };
}

function summarize(offer, combinations, search) {
  const top3 = offer
    .filter((item) => item.margin !== null)
    .sort((a, b) => b.margin - a.margin || compareId(a.id, b.id))
    .slice(0, 3);
  const reasons = {};
  const priceReasons = {};
  for (const { reason, priceReason } of offer) {
    if (reason) reasons[reason] = (reasons[reason] ?? 0) + 1;
    if (priceReason) priceReasons[priceReason] = (priceReasons[priceReason] ?? 0) + 1;
  }
  return {
    top3,
    offer,
    combinations,
    search,
    counts: {
      total: offer.length,
      eligible: offer.filter((item) => item.eligible).length,
      modelled: offer.filter((item) => item.probability !== null).length,
      priced: offer.filter((item) => item.decimal !== null).length,
      ranked: offer.filter((item) => item.margin !== null).length,
      reasons,
      priceReasons,
    },
  };
}

function offerItem(fixture, market, price, eligible, reason, probability, fallback = false) {
  const decimal = price.quote?.decimal ?? null;
  const breakEven = decimal === null ? null : 1 / decimal;
  return {
    id: `${fixture.id}:${market}`,
    fixtureId: fixture.id,
    eligible,
    probability,
    decimal,
    breakEven,
    margin: probability === null || breakEven === null ? null : probability - breakEven,
    reason,
    priceReason: price.reason,
    observedAt: price.quote?.observedAt ?? null,
    fallback,
  };
}

function serializeCombination(combo, bookmaker) {
  return {
    bookmaker,
    decimal: combo.decimal,
    legs: combo.legs.map(({ selection, quote }) => ({
      id: selection.id,
      fixtureId: selection.fixture.id,
      decimal: quote.decimal,
      observedAt: quote.observedAt,
    })),
  };
}

/** Run the three lists using normalized MatchData, recorded feed observations, and as-of M1 features. */
export async function selection(
  server,
  {
    matches,
    odds,
    date,
    market,
    bookmaker,
    asOf,
    features = new Map(),
    models = {},
    window = 5,
    minimumRate = 80,
    minOdd = 2,
    maxOdd = 3,
    maxLegs = 6,
    limit = 3,
  },
) {
  if (market !== 'btts' && market !== 'over25') throw new Error('Unsupported M1 market');
  const now = typeof asOf === 'number' ? asOf : Date.parse(asOf);
  if (!Number.isFinite(now) || !bookmaker || !/^\d{4}-\d{2}-\d{2}$/.test(date))
    throw new Error('Expected date, bookmaker and as-of time');
  if (
    !Number.isFinite(minOdd) ||
    !Number.isFinite(maxOdd) ||
    minOdd < 2 ||
    maxOdd > 20 ||
    minOdd > maxOdd ||
    !Number.isInteger(maxLegs) ||
    maxLegs < 2 ||
    maxLegs > 8 ||
    !Number.isInteger(limit) ||
    limit < 1 ||
    limit > 12
  )
    throw new Error('Invalid combination settings');
  const settings = {
    date,
    market,
    bookmaker,
    asOf: new Date(now).toISOString(),
    window,
    minimumRate,
    minOdd,
    maxOdd,
    maxLegs,
    limit,
  };
  const [
    { buildMarkets, comboCandidates, suggestCombinations, fixtureQuotes },
    { before },
    { occurrence },
    { predict },
  ] = await Promise.all([
    server.ssrLoadModule('/src/analysis/combinations.ts'),
    server.ssrLoadModule('/src/domain/models.ts'),
    server.ssrLoadModule('/src/analysis/engine.ts'),
    server.ssrLoadModule('/src/analysis/v2/predict.ts'),
  ]);
  const daily = matches.filter(
    ({ fixture }) => (fixture.sourceDate ?? fixture.kickoff.slice(0, 10)) === date,
  );
  const byId = new Map(daily.map(({ fixture }) => [fixture.id, fixture]));
  if (byId.size !== daily.length) throw new Error('Duplicate fixture in selection input');
  const prices = new Map(
    daily.map(({ fixture }) => [
      fixture.id,
      latestPrice(
        fixtureQuotes(fixture, odds).filter(
          (quote) => quote.bookmaker === bookmaker && quote.market === market,
        ),
        odds.kind,
        now,
      ),
    ]),
  );
  const applicableOdds = {
    ...odds,
    quotes: [...new Set([...prices.values()].map(({ quote }) => quote).filter(Boolean))],
  };
  const legacy = buildMarkets(daily, applicableOdds, window, now, minimumRate);
  const qualified = legacy.selections.filter((candidate) => candidate.market === market);
  const byFixture = new Map(qualified.map((candidate) => [candidate.fixture.id, candidate]));
  const offer = { A: [], B: [], C: [] };
  for (const data of daily) {
    const { fixture } = data;
    const price = prices.get(fixture.id);
    const invalid = fixtureReason(data, now);
    const evidence = byFixture.get(fixture.id);
    const history = invalid ? {} : historyState(data, market, window, now, before, occurrence);
    const historicalReason = invalid ?? (evidence ? null : history.historicalReason);
    const modelReason = invalid ?? history.modelReason;
    let legacyProbability = null;
    if (evidence && !modelReason) {
      const values = [evidence.model?.weightedProbability, evidence.model?.goalsProbability];
      if (values.every((value) => Number.isFinite(value) && value >= 0 && value <= 100))
        legacyProbability = Math.min(...values) / 100;
    }
    const row = features.get(fixture.id) ?? {};
    const preferred = modelReason ? null : predict(models.preferred, row, market);
    const useCore = !modelReason && !validProbability(preferred);
    const core = useCore ? predict(models.core, row, market) : null;
    const probability = validProbability(preferred)
      ? preferred
      : validProbability(core)
        ? core
        : null;
    const fallback = useCore && validProbability(core);
    const legacyReason =
      historicalReason ??
      modelReason ??
      (legacyProbability === null ? 'missing-probability' : null);
    const predictionReason = modelReason ?? (probability === null ? 'missing-probability' : null);
    offer.A.push(
      offerItem(fixture, market, price, Boolean(evidence), legacyReason, legacyProbability),
    );
    offer.B.push(
      offerItem(
        fixture,
        market,
        price,
        Boolean(evidence),
        historicalReason ?? predictionReason,
        evidence ? probability : null,
        Boolean(evidence) && fallback,
      ),
    );
    offer.C.push(
      offerItem(
        fixture,
        market,
        price,
        !invalid && !modelReason,
        predictionReason,
        probability,
        fallback,
      ),
    );
  }
  const opts = { minOdd, maxOdd, limit };
  const legacyLegs = comboCandidates(qualified, bookmaker, now, maxOdd);
  const legacySearch = searchPaths(legacyLegs, settings);
  const archive = (combos) => combos.map((combo) => serializeCombination(combo, bookmaker));
  const legacyCombinations = suggestCombinations(qualified, bookmaker, now, maxLegs, opts);
  const A = summarize(offer.A, archive(legacyCombinations), legacySearch.stats);
  const strictLegs = legacyLegs.filter(({ assessment }) => assessment.status === 'passes');
  A.fivePoint = {
    assessments: legacyLegs.map(({ selection, assessment }) => ({
      id: selection.id,
      ...assessment,
    })),
    combinations: archive(
      suggestCombinations(qualified, bookmaker, now, maxLegs, { ...opts, requirePriceCheck: true }),
    ),
    search: searchPaths(strictLegs, settings).stats,
  };

  function withModel(items) {
    const legs = items
      .filter((item) => item.margin !== null && item.decimal >= 1.1 && item.decimal <= maxOdd)
      .sort((a, b) => b.margin - a.margin || compareId(a.id, b.id))
      .map((item) => ({
        selection: { id: item.id, fixture: byId.get(item.fixtureId) },
        quote: prices.get(item.fixtureId).quote,
      }));
    const { found, stats } = searchPaths(legs, settings, true);
    const target = (minOdd + maxOdd) / 2;
    found.sort(
      (a, b) =>
        Math.abs(a.decimal - target) - Math.abs(b.decimal - target) ||
        a.legs.length - b.legs.length,
    );
    return summarize(items, archive(found.slice(0, limit)), stats);
  }
  return { settings, A, B: withModel(offer.B), C: withModel(offer.C) };
}
