import {
  comboModelEvidence,
  assessComboPrice,
  comboChance,
  type ComboModelEvidence,
} from './combo-assessment';
import { before, type Fixture, type MatchData, type DataAvailability } from '../domain/models';
import { canonicalClubName } from '../domain/club-names';
import type { OddsQuote, OddsSnapshot } from '../domain/spotlight';
import { fixtureDivision } from '../domain/competitions';
import { occurrence, marketLabels, type Market } from './engine';

export const comboRates = [50, 60, 70, 80, 90, 100] as const;
/** `minimumRate` without a form requirement: the viewer selects on the Pro chance instead. */
export const anyForm = 0;
/** The markets with a Pro chance (`PRO_MARKETS`). */
const proComboMarkets: Market[] = ['over15', 'over25', 'btts'];
export const comboMarkets: Market[] = [
  'over05',
  'over15',
  'over25',
  'over35',
  'under25',
  'btts',
  'firstHalf05',
  'firstHalf15',
];
export interface PerfectSelection {
  id: string;
  fixture: Fixture;
  market: Market;
  label: string;
  homeEvidence: Fixture[];
  awayEvidence: Fixture[];
  quotes: OddsQuote[];
  model?: ComboModelEvidence;
  oddsKind?: OddsSnapshot['kind'];
}
export interface MarketsReport {
  blockedFixtures?: number;
  availability?: DataAvailability[];
  window: number;
  fixtures: { fixture: Fixture; quotes: OddsQuote[] }[];
  selections: PerfectSelection[];
  odds: Omit<OddsSnapshot, 'quotes'>;
}
export interface ComboLeg {
  selection: PerfectSelection;
  quote: OddsQuote;
}
export interface Combination {
  evaluationMode?: 'history' | 'review' | 'strict';
  priceChecked?: boolean;
  bookmaker: string;
  legs: ComboLeg[];
  decimal: number;
}
export function fixtureQuotes(f: Fixture, odds: OddsSnapshot): OddsQuote[] {
  const home = canonicalClubName(f.home.name),
    away = canonicalClubName(f.away.name);
  if (!home || !away) return [];
  return odds.quotes.filter(
    (q) =>
      q.home === home &&
      q.away === away &&
      Number.isFinite(q.decimal) &&
      q.decimal > 1 &&
      // A quote date may be the local source date or, for a late kickoff, the UTC date of
      // that same kickoff. A timed quote must also match the known kickoff itself.
      (q.kickoff === null
        ? q.date === (f.sourceDate ?? f.kickoff.slice(0, 10))
        : f.kickoffKnown !== false &&
          [f.sourceDate ?? f.kickoff.slice(0, 10), f.kickoff.slice(0, 10)].includes(q.date) &&
          Math.abs(Date.parse(q.kickoff) - Date.parse(f.kickoff)) <= 60000),
  );
}
export function buildMarkets(
  matches: MatchData[],
  odds: OddsSnapshot,
  window = 5,
  now = Date.now(),
  minimumRate = 100,
): MarketsReport {
  const onPro = minimumRate === anyForm;
  if (!onPro && !comboRates.some((rate) => rate === minimumRate))
    throw new Error('Ongeldige historische drempel');
  if (![5, 10, 20].includes(window)) throw new Error('Ongeldig analysevenster');
  const fixtures: MarketsReport['fixtures'] = [],
    selections: PerfectSelection[] = [];
  let blockedFixtures = 0;
  for (const data of matches) {
    const f = data.fixture;
    if (f.status !== 'scheduled' || f.kickoffKnown === false || !(Date.parse(f.kickoff) > now))
      continue;
    const quotes = fixtureQuotes(f, odds);
    fixtures.push({ fixture: f, quotes });
    if (
      [data.availability, f.availability].some(
        (a) => a?.status === 'partial' || a?.status === 'stale',
      )
    ) {
      blockedFixtures++;
      continue;
    }
    const history = (rows: Fixture[], team: string) =>
      before(rows, new Date(Math.min(now, Date.parse(f.kickoff))).toISOString())
        .filter((row) => row.home.id === team || row.away.id === team)
        .slice(0, window);
    const homeEvidence = history(data.homeHistory, f.home.id),
      awayEvidence = history(data.awayHistory, f.away.id);
    if (homeEvidence.length !== window || awayEvidence.length !== window) continue;
    for (const market of onPro ? proComboMarkets : comboMarkets) {
      const qualifies = (rows: Fixture[], team: string) => {
        const values = rows.map((row) => occurrence(row, team, market));
        return (
          values.every((v) => v !== null) &&
          values.filter((v) => v === true).length * 100 >= minimumRate * window
        );
      };
      if (!qualifies(homeEvidence, f.home.id) || !qualifies(awayEvidence, f.away.id)) continue;
      const marketQuotes = quotes.filter((q) => q.market === market);
      // Without the form requirement every match qualifies; leave out what cannot be proposed.
      if (onPro && !marketQuotes.some((q) => q.decimal >= 1.1)) continue;
      selections.push({
        id: `${f.id}:${market}`,
        fixture: f,
        market,
        label: marketLabels[market],
        homeEvidence,
        awayEvidence,
        model: comboModelEvidence(data, market, now),
        oddsKind: odds.kind,
        quotes: marketQuotes,
      });
    }
  }
  const { quotes: _, ...metadata } = odds;
  return {
    window,
    fixtures,
    selections,
    blockedFixtures,
    odds: metadata,
    availability: matches.flatMap((d) =>
      [d.availability, d.fixture.availability].filter((a): a is DataAvailability => !!a),
    ),
  };
}
/** Pick the newest applicable price first; never cherry-pick an older price that passes a filter. */
export function comboCandidates(
  selections: PerfectSelection[],
  bookmaker: string,
  now: number,
  maxOdd: number,
) {
  const time = (q: OddsQuote) => {
    const timestamp = Date.parse(q.observedAt ?? q.updatedAt ?? '');
    return Number.isFinite(timestamp) ? timestamp : -Infinity;
  };
  return selections.flatMap((selection) => {
    if (
      selection.fixture.status !== 'scheduled' ||
      selection.fixture.kickoffKnown === false ||
      !(Date.parse(selection.fixture.kickoff) > now)
    )
      return [];
    const quote = selection.quotes
      .filter(
        (q) =>
          q.bookmaker === bookmaker &&
          q.market === selection.market &&
          Number.isFinite(q.decimal) &&
          q.decimal > 1,
      )
      .sort((a, b) => time(b) - time(a))[0];
    if (!quote || quote.decimal < 1.1 || quote.decimal > maxOdd) return [];
    return [{ selection, quote, assessment: assessComboPrice(selection, quote, now) }];
  });
}
export function comboEvidenceOrder(legs: ComboLeg[], now: number) {
  const tiers = { 'both-above': 0, disagree: 1, 'both-below': 2, unavailable: 3 };
  const assessments = legs.map((l) => assessComboPrice(l.selection, l.quote, now));
  const ranks = assessments.map((a) => tiers[a.comparison]);
  return {
    worst: Math.max(...ranks),
    average: ranks.reduce((s, v) => s + v, 0) / ranks.length,
    margin: Math.min(...assessments.map((a) => a.margin ?? -Infinity)),
  };
}
function compareEvidence(a: ComboLeg[], b: ComboLeg[], now: number) {
  const x = comboEvidenceOrder(a, now),
    y = comboEvidenceOrder(b, now);
  return x.worst - y.worst || x.average - y.average || y.margin - x.margin || 0;
}
/** Paths that all proposals of one request may visit together. */
const searchSteps = 50000;
// Quotes are indicative: unknown or stale timestamps remain explicitly visible in the UI.
export function suggestCombinations(
  selections: PerfectSelection[],
  bookmaker: string,
  now = Date.now(),
  maxLegs = 6,
  options: {
    limit?: number;
    /** Prefer different markets and fewer repeated matches; includes `spread`. */
    diverse?: boolean;
    /** Every match in at most a third of the proposals, as long as there are enough matches. */
    spread?: boolean;
    minOdd?: number;
    maxOdd?: number;
    requirePriceCheck?: boolean;
    rankByAssessment?: boolean;
    /**
     * Pro chosen: rank by the model edge of the whole combination (chance × odd − 1),
     * best first. The historical filter and price check are unchanged.
     */
    rankByChance?: boolean;
    /** Selected on Pro: the highest chance of the whole combination first. */
    rankByProbability?: boolean;
  } = {},
): Combination[] {
  const minOdd = options.minOdd ?? 2,
    maxOdd = options.maxOdd ?? 3;
  if (
    !Number.isFinite(minOdd) ||
    !Number.isFinite(maxOdd) ||
    minOdd < 2 ||
    maxOdd > 20 ||
    minOdd > maxOdd
  )
    return [];
  const target = (minOdd + maxOdd) / 2;
  const legs: ComboLeg[] = comboCandidates(selections, bookmaker, now, maxOdd).filter(
    (candidate) => !options.requirePriceCheck || candidate.assessment.status === 'passes',
  );
  // Model edge of a set of legs at its combined odd; unknown chances rank last.
  const edgeOf = (path: ComboLeg[]) => {
    const decimal = path.reduce((d, l) => d * l.quote.decimal, 1);
    const chance = comboChance(path, decimal);
    return chance ? (chance.probability / 100) * decimal - 1 : -Infinity;
  };
  const probabilityOf = (path: ComboLeg[]) =>
    comboChance(
      path,
      path.reduce((d, l) => d * l.quote.decimal, 1),
    )?.probability ?? -Infinity;
  if (options.rankByProbability) {
    // The least chance given up per step in odds comes first.
    const cost = (l: ComboLeg) => -Math.log(probabilityOf([l]) / 100) / Math.log(l.quote.decimal);
    const costs = new Map(legs.map((l) => [l, probabilityOf([l]) > 0 ? cost(l) : Infinity]));
    legs.sort(
      (a, b) => costs.get(a)! - costs.get(b)! || a.selection.id.localeCompare(b.selection.id),
    );
  } else if (options.rankByChance)
    // Explore the legs with the best model edge first; the search has a visit cap.
    legs.sort((a, b) => edgeOf([b]) - edgeOf([a]) || a.selection.id.localeCompare(b.selection.id));
  else if (options.rankByAssessment)
    legs.sort(
      (a, b) => compareEvidence([a], [b], now) || a.selection.id.localeCompare(b.selection.id),
    );
  // A full search can retain 50,000 paths. Compute each path's assessment once.
  const evidenceCache = new WeakMap<ComboLeg[], ReturnType<typeof comboEvidenceOrder>>();
  const evidence = (path: ComboLeg[]) => {
    let value = evidenceCache.get(path);
    if (!value) {
      value = comboEvidenceOrder(path, now);
      evidenceCache.set(path, value);
    }
    return value;
  };
  const comparePaths = (a: ComboLeg[], b: ComboLeg[]) => {
    const x = evidence(a),
      y = evidence(b);
    return x.worst - y.worst || x.average - y.average || y.margin - x.margin || 0;
  };
  function search(all: ComboLeg[], steps: number): Combination[] {
    // Few enough to try them all together, instead of only combinations with the first match.
    const legs = options.rankByProbability ? all.slice(0, 14) : all;
    const found: Combination[] = [];
    let visits = 0;
    function visit(start: number, picked: ComboLeg[], decimal: number) {
      if (++visits > steps) return;
      if (picked.length >= 2 && decimal >= minOdd && decimal <= maxOdd) {
        found.push({
          bookmaker,
          legs: picked,
          decimal,
          priceChecked: options.requirePriceCheck ?? false,
          evaluationMode: options.requirePriceCheck
            ? 'strict'
            : options.rankByAssessment
              ? 'review'
              : 'history',
        });
      }
      if (picked.length === Math.max(2, Math.min(8, maxLegs))) return;
      for (let i = start; i < legs.length && visits < steps; i++) {
        const leg = legs[i],
          next = decimal * leg.quote.decimal;
        const fixture = leg.selection.fixture;
        if (
          next > maxOdd ||
          picked.some(
            ({ selection: { fixture: other } }) =>
              other.id === fixture.id ||
              [other.home.id, other.away.id].some(
                (id) => id === fixture.home.id || id === fixture.away.id,
              ),
          )
        )
          continue;
        visit(i + 1, [...picked, leg], next);
      }
    }
    visit(0, [], 1);
    return found;
  }
  const edges = new WeakMap<Combination, number>();
  const edge = (c: Combination) => {
    let value = edges.get(c);
    if (value === undefined) {
      value = options.rankByProbability ? probabilityOf(c.legs) / 100 : edgeOf(c.legs);
      edges.set(c, value);
    }
    return value;
  };
  const ranked = options.rankByChance || options.rankByProbability;
  const compare = (a: Combination, b: Combination) =>
    (ranked ? edge(b) - edge(a) || 0 : 0) ||
    (options.rankByAssessment ? comparePaths(a.legs, b.legs) : 0) ||
    Math.abs(a.decimal - target) - Math.abs(b.decimal - target) ||
    a.legs.length - b.legs.length;
  const limit = Math.max(1, Math.min(12, options.limit ?? 3));
  if (!options.diverse && !options.spread)
    return search(legs, searchSteps).sort(compare).slice(0, limit);
  const selected: Combination[] = [];
  const usedMatches = new Map<string, number>();
  const usedMarkets = new Map<string, number>();
  const used = (counts: Map<string, number>, key: string) => counts.get(key) ?? 0;
  const matchesOf = (combo: Combination) => combo.legs.map((l) => l.selection.fixture.id);
  const marketsOf = (combo: Combination) => new Set(combo.legs.map((l) => l.selection.market));
  const varied = (combo: Combination) => {
    const markets = marketsOf(combo);
    const repetition =
      matchesOf(combo).reduce((n, id) => n + used(usedMatches, id), 0) / combo.legs.length;
    const marketRepetition =
      [...markets].reduce((n, m) => n + used(usedMarkets, m), 0) / markets.size;
    // With Pro the model edge leads (in percentage points); variety breaks near-ties.
    const lead = ranked ? (Number.isFinite(edge(combo)) ? edge(combo) * 100 : -1000) : 0;
    return (
      lead +
      markets.size / combo.legs.length -
      repetition * 2 -
      marketRepetition * 0.5 -
      Math.abs(combo.decimal - target) * 0.1
    );
  };
  const best = (combos: Combination[]) => {
    if (!options.diverse) return combos.reduce((a, b) => (compare(b, a) < 0 ? b : a));
    const tier = (combo: Combination) =>
      options.rankByAssessment && !ranked ? evidence(combo.legs).worst : 0;
    const top = combos.reduce((n, combo) => Math.min(n, tier(combo)), Infinity);
    let winner = combos[0],
      score = -Infinity;
    for (const combo of combos) {
      if (tier(combo) !== top) continue;
      const value = varied(combo);
      if (value > score) [winner, score] = [combo, value];
    }
    return winner;
  };
  const known = new Set<string>();
  const keyOf = (combo: Combination) =>
    combo.legs
      .map((l) => l.selection.id)
      .sort()
      .join('|');
  /**
   * The strongest selection is part of the best combination of every search, so one search
   * for all proposals repeats the same match in each of them. Every proposal therefore gets
   * its own search, without the matches that already had their share and preferably without
   * those of the previous proposal. Too few matches: the share grows one step at a time.
   */
  const next = () => {
    for (let share = Math.ceil(limit / 3); share <= limit; share++)
      for (const repeat of [false, true]) {
        const previous = new Set(repeat || !selected.length ? [] : matchesOf(selected.at(-1)!));
        const allowed = legs.filter(({ selection: { fixture } }) => {
          return used(usedMatches, fixture.id) < share && !previous.has(fixture.id);
        });
        const combos = search(allowed, Math.floor(searchSteps / limit)).filter(
          (combo) => !known.has(keyOf(combo)),
        );
        if (combos.length) return best(combos);
      }
  };
  while (selected.length < limit) {
    const combo = next();
    if (!combo) break;
    selected.push(combo);
    known.add(keyOf(combo));
    for (const id of matchesOf(combo)) usedMatches.set(id, used(usedMatches, id) + 1);
    for (const market of marketsOf(combo)) usedMarkets.set(market, used(usedMarkets, market) + 1);
  }
  return selected;
}
