// Fixed research assumptions. Inputs are unique fixtures in one league, with ISO
// calendar dates and stable string club IDs. The caller controls season coverage.
const HALF_LIFE_DAYS = 180;
const LEAGUE_PRIOR_GAMES = 20;
const PRIOR_GOALS = 12;
const ADJUSTMENT_PASSES = 4;

function club() {
  return {
    scored: PRIOR_GOALS,
    conceded: PRIOR_GOALS,
    expectedFor: PRIOR_GOALS,
    expectedAgainst: PRIOR_GOALS,
    attack: 1,
    vulnerability: 1,
  };
}

function fixtureOrder(a, b) {
  return (
    a.date.localeCompare(b.date) || a.home.localeCompare(b.home) || a.away.localeCompare(b.away)
  );
}

// Two independent Poisson scores. Over 1.5 is the union of three disjoint events.
function routes(homeLambda, awayLambda) {
  const homeBlank = Math.exp(-homeLambda);
  const awayBlank = Math.exp(-awayLambda);
  const both = (1 - homeBlank) * (1 - awayBlank);
  const homeOnly = (1 - homeBlank * (1 + homeLambda)) * awayBlank;
  const awayOnly = (1 - awayBlank * (1 + awayLambda)) * homeBlank;
  return {
    homeLambda,
    awayLambda,
    both,
    homeOnly,
    awayOnly,
    probability: both + homeOnly + awayOnly,
  };
}

export function predictStrength(history, target, { adjustOpponents = true } = {}) {
  const cutoff = Date.parse(target.date);
  if (!Number.isFinite(cutoff) || !target.home || !target.away || target.home === target.away)
    throw new Error('Invalid target fixture');
  const clubs = new Map();
  function getClub(id) {
    if (!clubs.has(id)) clubs.set(id, club());
    return clubs.get(id);
  }

  // League-level home advantage, with a weak fixed starting value for sparse histories.
  let games = LEAGUE_PRIOR_GAMES;
  let homeTotal = 1.5 * games;
  let awayTotal = 1.2 * games;
  const matches = [];
  const previous = history.filter((m) => m.date < target.date).sort(fixtureOrder);
  for (const m of previous) {
    const { homeGoals, awayGoals } = m;
    if (
      (m.status && m.status !== 'finished') ||
      !Number.isInteger(homeGoals) ||
      !Number.isInteger(awayGoals) ||
      homeGoals < 0 ||
      awayGoals < 0
    )
      continue;
    const days = (cutoff - Date.parse(m.date)) / 86400000;
    if (!Number.isFinite(days) || days <= 0 || !m.home || !m.away || m.home === m.away)
      throw new Error('Invalid history fixture');
    const weight = 2 ** (-days / HALF_LIFE_DAYS);
    const home = getClub(m.home);
    const away = getClub(m.away);
    games += weight;
    homeTotal += weight * homeGoals;
    awayTotal += weight * awayGoals;
    home.scored += weight * homeGoals;
    away.conceded += weight * homeGoals;
    away.scored += weight * awayGoals;
    home.conceded += weight * awayGoals;
    matches.push({ home, away, weight });
  }
  const homeRate = homeTotal / games;
  const awayRate = awayTotal / games;

  // Each factor starts at 1 with a prior of 12 goals in both numerator and
  // denominator. A single pass measures raw attack and defensive vulnerability
  // relative to the venue baseline. Later passes adjust the expected goals for
  // the strength of the opponents faced. Update all clubs simultaneously.
  const passes = adjustOpponents ? ADJUSTMENT_PASSES : 1;
  for (let pass = 0; pass < passes; pass++) {
    for (const { home, away, weight } of matches) {
      home.expectedFor += weight * homeRate * away.vulnerability;
      away.expectedAgainst += weight * homeRate * home.attack;
      away.expectedFor += weight * awayRate * home.vulnerability;
      home.expectedAgainst += weight * awayRate * away.attack;
    }
    for (const team of clubs.values()) {
      team.attack = team.scored / team.expectedFor;
      team.vulnerability = team.conceded / team.expectedAgainst;
      team.expectedFor = team.expectedAgainst = PRIOR_GOALS;
    }
  }
  const home = getClub(target.home);
  const away = getClub(target.away);
  return routes(
    homeRate * home.attack * away.vulnerability,
    awayRate * away.attack * home.vulnerability,
  );
}
