import { describe, expect, it } from 'vitest';
import { buildMarkets, suggestCombinations, fixtureQuotes } from '../src/analysis/combinations';
import { demoFixtures } from '../src/demo/data';
import type { Fixture, MatchData } from '../src/domain/models';
import type { OddsSnapshot } from '../src/domain/spotlight';
const now = Date.parse('2026-09-12T10:00:00Z');
const fixtures = demoFixtures('2026-09-12');
function match(f: Fixture): MatchData {
  const history = (team: Fixture['home']) =>
    Array.from({ length: 5 }, (_, i): Fixture => ({
      ...f,
      id: `${team.id}-${i}`,
      home: team,
      away: { ...f.away, id: 'opponent' },
      kickoff: `2026-09-0${i + 1}T12:00:00Z`,
      status: 'finished',
      homeGoals: 2,
      awayGoals: 1,
      halfHomeGoals: 1,
      halfAwayGoals: 0,
    }));
  return {
    fixture: f,
    homeHistory: history(f.home),
    awayHistory: history(f.away),
    h2h: [],
    source: 'demo',
    updatedAt: new Date(now).toISOString(),
    warnings: [],
  };
}
const data = fixtures.map(match);
const odds: OddsSnapshot = {
  source: 'Test',
  kind: 'snapshot',
  message: '',
  fetchedAt: new Date(now).toISOString(),
  quotes: fixtures.flatMap((f) => [
    {
      home: f.home.name,
      away: f.away.name,
      date: '2026-09-12',
      kickoff: f.kickoff,
      market: 'over25',
      bookmaker: 'A',
      decimal: 1.6,
      updatedAt: null,
    },
    {
      home: f.home.name,
      away: f.away.name,
      date: '2026-09-12',
      kickoff: f.kickoff,
      market: 'over25',
      bookmaker: 'B',
      decimal: 1.2,
      updatedAt: null,
    },
  ]),
};
describe('historically perfect combinations', () => {
  it('requires a full window for both teams and preserves inspectable evidence', () => {
    const r = buildMarkets(data, odds, 5, now);
    const over = r.selections.filter((s) => s.market === 'over25');
    expect(over).toHaveLength(4);
    expect(over[0].homeEvidence).toHaveLength(5);
    expect(over[0].awayEvidence).toHaveLength(5);
    expect(buildMarkets(data, odds, 10, now).selections).toHaveLength(0);
    expect(buildMarkets([{ ...data[0], awayHistory: [] }], odds, 5, now).selections).toHaveLength(
      0,
    );
  });
  it('does not turn missing data or a losing observation into a 100% selection', () => {
    for (const value of [null, 0]) {
      const d = structuredClone(data[0]);
      d.homeHistory[0].homeGoals = value;
      d.homeHistory[0].awayGoals = 0;
      expect(buildMarkets([d], odds, 5, now).selections.some((s) => s.market === 'over25')).toBe(
        false,
      );
    }
    const d = structuredClone(data[0]);
    d.awayHistory[0].halfHomeGoals = null;
    expect(buildMarkets([d], odds, 5, now).selections.some((s) => s.market === 'firstHalf05')).toBe(
      false,
    );
  });
  it('excludes duplicates, future observations and started fixtures', () => {
    const d = structuredClone(data[0]);
    d.homeHistory[0] = d.homeHistory[1];
    expect(buildMarkets([d], odds, 5, now).selections).toHaveLength(0);
    d.homeHistory[0] = { ...data[0].homeHistory[0], kickoff: '2026-09-12T11:00:00Z' };
    expect(buildMarkets([d], odds, 5, now).selections).toHaveLength(0);
    expect(buildMarkets(data, odds, 5, Date.parse('2026-09-13')).fixtures).toHaveLength(0);
  });
  it('multiplies actual prices at one bookmaker with one leg per fixture', () => {
    const r = buildMarkets(data, odds, 5, now);
    const combos = suggestCombinations(r.selections, 'A', now);
    expect(combos.length).toBeGreaterThan(0);
    for (const c of combos) {
      expect(c.decimal).toBeCloseTo(2.56);
      expect(new Set(c.legs.map((l) => l.selection.fixture.id)).size).toBe(c.legs.length);
      expect(c.legs.every((l) => l.quote.bookmaker === 'A')).toBe(true);
    }
    expect(
      suggestCombinations(
        r.selections.filter((s) => s.fixture.id === fixtures[0].id),
        'A',
        now,
      ),
    ).toHaveLength(0);
    expect(suggestCombinations(r.selections, 'Unknown', now)).toHaveLength(0);
    expect(suggestCombinations(r.selections, 'A', Date.parse('2026-09-13'))).toHaveLength(0);
  });
  it('keeps unpriced patterns visible without manufacturing a combo', () => {
    const r = buildMarkets(data, { ...odds, quotes: [] }, 5, now);
    expect(r.selections.length).toBeGreaterThan(0);
    expect(suggestCombinations(r.selections, 'A', now)).toHaveLength(0);
  });
  it('does not attach prices for the wrong date, teams or kickoff', () => {
    const q = odds.quotes[0];
    for (const wrong of [
      { ...q, kickoff: null, date: '2026-09-13' },
      { ...q, date: '2026-09-13' },
      { ...q, home: q.away, away: q.home },
      { ...q, kickoff: '2026-09-12T23:00:00Z' },
    ])
      expect(fixtureQuotes(fixtures[0], { ...odds, quotes: [wrong] })).toHaveLength(0);
    expect(fixtureQuotes(fixtures[0], { ...odds, quotes: [{ ...q, kickoff: null }] })).toHaveLength(
      1,
    );
  });
  it('matches a timed quote on the kickoff when its UTC date differs from the local date', () => {
    // 00:30 in Madrid on 15 December is 23:30 UTC on 14 December.
    const late = { ...fixtures[0], sourceDate: '2026-12-15', kickoff: '2026-12-14T23:30:00.000Z' };
    const q = { ...odds.quotes[0], date: '2026-12-14', kickoff: late.kickoff };
    expect(fixtureQuotes(late, { ...odds, quotes: [q] })).toHaveLength(1);
  });
  it('never attaches a timed quote to a fixture without a known kickoff', () => {
    const unknown = { ...fixtures[0], kickoffKnown: false, kickoff: '2026-09-12T00:00:00.000Z' };
    const q = { ...odds.quotes[0], kickoff: unknown.kickoff };
    expect(fixtureQuotes(unknown, { ...odds, quotes: [q] })).toHaveLength(0);
  });
});

it('combines different dates and can reach the target with seven low-priced legs', () => {
  const r = buildMarkets(data, odds, 5, now);
  const base = r.selections.find((s) => s.market === 'over25')!;
  const selections = Array.from({ length: 7 }, (_, i) => ({
    ...base,
    id: `future-${i}:over25`,
    fixture: {
      ...base.fixture,
      id: `future-${i}`,
      home: { ...base.fixture.home, id: `home-${i}` },
      away: { ...base.fixture.away, id: `away-${i}` },
      kickoff: `2026-09-${13 + i}T14:00:00Z`,
    },
    quotes: [{ ...base.quotes[0], decimal: 1.11 }],
  }));
  expect(suggestCombinations(selections, 'A', now)).toHaveLength(0);
  const combos = suggestCombinations(selections, 'A', now, 8);
  expect(combos[0].legs).toHaveLength(7);
  expect(combos[0].decimal).toBeCloseTo(1.11 ** 7);
  expect(combos[0].decimal).toBeGreaterThanOrEqual(2);
  expect(combos[0].decimal).toBeLessThanOrEqual(3);
});

it('only relaxes the historical threshold explicitly, with full observed windows', () => {
  const d = structuredClone(data[0]);
  d.homeHistory[0].homeGoals = 0;
  d.homeHistory[0].awayGoals = 0;
  expect(buildMarkets([d], odds, 5, now).selections.some((s) => s.market === 'over25')).toBe(false);
  expect(buildMarkets([d], odds, 5, now, 80).selections.some((s) => s.market === 'over25')).toBe(
    true,
  );
  expect(buildMarkets([d], odds, 5, now, 90).selections.some((s) => s.market === 'over25')).toBe(
    false,
  );
  d.homeHistory[0].homeGoals = null;
  expect(buildMarkets([d], odds, 5, now, 80).selections.some((s) => s.market === 'over25')).toBe(
    false,
  );
});

it('excludes odds below 1.10 while including the boundary', () => {
  const base = buildMarkets(data, odds, 5, now).selections.find((s) => s.market === 'over25')!;
  const selections = [1.03, 1.099, 1.1, 2].map((decimal, i) => ({
    ...base,
    id: `minimum-${i}:over25`,
    fixture: {
      ...base.fixture,
      id: `minimum-${i}`,
      home: { ...base.fixture.home, id: `home-${i}` },
      away: { ...base.fixture.away, id: `away-${i}` },
    },
    quotes: [{ ...base.quotes[0], bookmaker: 'A', decimal }],
  }));
  const combos = suggestCombinations(selections, 'A', now, 8);
  expect(combos).toHaveLength(1);
  expect(combos[0].legs.map((leg) => leg.quote.decimal).sort()).toEqual([1.1, 2]);
  expect(combos[0].decimal).toBeCloseTo(2.2);
});

it.each(['home', 'away'] as const)(
  'excludes a returning team on another date even when it plays %s',
  (side) => {
    const base = buildMarkets(data, odds, 5, now).selections.find((s) => s.market === 'over25')!;
    const make = (id: string, home: string, away: string, day: number) => ({
      ...base,
      id,
      fixture: {
        ...base.fixture,
        id,
        kickoff: `2026-09-${day}T18:00:00Z`,
        home: { ...base.fixture.home, id: home, name: home },
        away: { ...base.fixture.away, id: away, name: away },
      },
      quotes: [{ ...base.quotes[0], decimal: 1.6 }],
    });
    const first = make('wednesday', 'rayo', 'espanyol', 16);
    const repeated = make(
      'saturday',
      side === 'home' ? 'espanyol' : 'elche',
      side === 'away' ? 'espanyol' : 'elche',
      19,
    );
    expect(suggestCombinations([first, repeated], 'A', now)).toHaveLength(0);
    const independent = make('independent', 'arsenal', 'chelsea', 19);
    const combos = suggestCombinations([first, repeated, independent], 'A', now);
    expect(combos).toHaveLength(2);
    for (const combo of combos) {
      const teams = combo.legs.flatMap((l) => [
        l.selection.fixture.home.id,
        l.selection.fixture.away.id,
      ]);
      expect(new Set(teams).size).toBe(teams.length);
      expect(combo.decimal).toBeCloseTo(2.56);
    }
  },
);

it('offers market variation within the same odds and team constraints', () => {
  const base = buildMarkets(data, odds, 5, now).selections.find((s) => s.market === 'over25')!;
  const selections = Array.from({ length: 5 }, (_, i) =>
    ['over15', 'btts'].map((market) => ({
      ...base,
      id: `varied-${i}:${market}`,
      market: market as typeof base.market,
      fixture: {
        ...base.fixture,
        id: `varied-${i}`,
        home: { ...base.fixture.home, id: `home-${i}` },
        away: { ...base.fixture.away, id: `away-${i}` },
      },
      quotes: [{ ...base.quotes[0], market, decimal: 1.5 }],
    })),
  ).flat();
  const combos = suggestCombinations(selections, 'A', now, 8, { limit: 9, diverse: true });
  expect(combos).toHaveLength(9);
  expect(new Set(combos[0].legs.map((l) => l.selection.market)).size).toBe(2);
  expect(
    new Set(
      combos.map((c) =>
        c.legs
          .map((l) => l.selection.id)
          .sort()
          .join('|'),
      ),
    ).size,
  ).toBe(9);
  for (const combo of combos) {
    expect(combo.decimal).toBeCloseTo(2.25);
    const teams = combo.legs.flatMap((l) => [
      l.selection.fixture.home.id,
      l.selection.fixture.away.id,
    ]);
    expect(new Set(teams).size).toBe(teams.length);
  }
  expect(suggestCombinations(selections, 'Unknown', now, 8, { limit: 9, diverse: true })).toEqual(
    [],
  );
});

it('finds higher target odds without changing the homepage defaults and archives them', async () => {
  const { saveProposal, readHistory } = await import('../src/domain/combo-history');
  const selections = buildMarkets(data, odds, 5, now)
    .selections.filter((s) => s.market === 'over25')
    .map((s) => ({ ...s, quotes: s.quotes.map((q) => ({ ...q, decimal: 2.5 })) }));
  expect(suggestCombinations(selections, 'A', now)).toHaveLength(0);
  const combos = suggestCombinations(selections, 'A', now, 8, {
    minOdd: 5,
    maxOdd: 7,
    limit: 9,
    diverse: true,
  });
  expect(combos.length).toBeGreaterThan(0);
  expect(combos.every((c) => c.decimal === 6.25)).toBe(true);
  const saved = saveProposal(combos[0], 5, 60, now);
  expect(saved).not.toBeNull();
  expect(readHistory(JSON.stringify({ version: 1, combos: [saved] }))[0].minimumRate).toBe(60);
  for (const [minOdd, maxOdd] of [
    [1, 3],
    [5, 4],
    [2, 21],
    [NaN, 3],
  ])
    expect(suggestCombinations(selections, 'A', now, 8, { minOdd, maxOdd })).toHaveLength(0);
});
it('applies lower historical thresholds only when explicitly selected', () => {
  const d = structuredClone(data[0]);
  for (const side of ['homeHistory', 'awayHistory'] as const)
    for (const i of [0, 1]) {
      d[side][i].homeGoals = 0;
      d[side][i].awayGoals = 0;
    }
  expect(buildMarkets([d], odds, 5, now, 60).selections.some((s) => s.market === 'over25')).toBe(
    true,
  );
  expect(buildMarkets([d], odds, 5, now, 70).selections.some((s) => s.market === 'over25')).toBe(
    false,
  );
  expect(buildMarkets([d], odds, 5, now).selections.some((s) => s.market === 'over25')).toBe(false);
  expect(() => buildMarkets([d], odds, 5, now, 40)).toThrow();
});

it('continues searching inside the target range instead of stopping at the first valid prefix', () => {
  const base = buildMarkets(data, odds, 5, now).selections.find((s) => s.market === 'over25')!;
  const rows = [1.4, 1.5, 1.2].map((decimal, i) => ({
    ...base,
    id: `target-${i}`,
    fixture: {
      ...base.fixture,
      id: `target-${i}`,
      home: { ...base.fixture.home, id: `home-${i}` },
      away: { ...base.fixture.away, id: `away-${i}` },
    },
    quotes: [{ ...base.quotes[0], decimal }],
  }));
  const combos = suggestCombinations(rows, 'A', now, 8);
  expect(combos[0].decimal).toBeCloseTo(2.52);
  expect(combos[0].legs).toHaveLength(3);
});

it('with Pro ranks proposals by the model edge of the whole combination', () => {
  const r = buildMarkets(data, odds, 5, now);
  const base = r.selections.find((s) => s.market === 'over25')!;
  // Four legs at 1.5; Pro chances differ per leg. Best pair: 80% × 75% at 2.25 (+35%).
  const pro = [55, 80, 60, 75];
  const selections = pro.map((p, i) => ({
    ...base,
    id: `leg-${i}:over25`,
    fixture: {
      ...base.fixture,
      id: `leg-${i}`,
      home: { ...base.fixture.home, id: `home-${i}` },
      away: { ...base.fixture.away, id: `away-${i}` },
      kickoff: `2026-09-${13 + i}T14:00:00Z`,
    },
    model: { ...base.model!, proProbability: p },
    quotes: [{ ...base.quotes[0], decimal: 1.5 }],
  }));
  const options = { minOdd: 2, maxOdd: 2.5, limit: 6 };
  const ranked = suggestCombinations(selections, 'A', now, 2, { ...options, rankByChance: true });
  expect(ranked[0].legs.map((l) => l.selection.id).sort()).toEqual([
    'leg-1:over25',
    'leg-3:over25',
  ]);
  const edges = ranked.map(
    (c) =>
      c.legs.reduce((x, l) => x * (l.selection.model!.proProbability! / 100), 1) * c.decimal - 1,
  );
  expect(edges).toEqual([...edges].sort((a, b) => b - a));
  // The diverse picker keeps the best edge first as well.
  const diverse = suggestCombinations(selections, 'A', now, 2, {
    ...options,
    diverse: true,
    rankByAssessment: true,
    rankByChance: true,
  });
  expect(diverse[0].legs.map((l) => l.selection.id).sort()).toEqual([
    'leg-1:over25',
    'leg-3:over25',
  ]);
  // Without Pro the order is unchanged (closest to the target odd, fewest legs).
  const plain = suggestCombinations(selections, 'A', now, 2, options);
  expect(plain.map((c) => c.decimal)).toEqual(plain.map(() => 2.25));
});

describe('repeated matches between proposals', () => {
  const base = buildMarkets(data, odds, 5, now).selections.find((s) => s.market === 'over25')!;
  /** One match per entry: the odd offered and the chance according to the model. */
  const matches = (entries: [decimal: number, chance: number][]) =>
    entries.map(([decimal, chance], i) => ({
      ...base,
      id: `m${i}:over25`,
      fixture: {
        ...base.fixture,
        id: `m${i}`,
        home: { ...base.fixture.home, id: `home-${i}` },
        away: { ...base.fixture.away, id: `away-${i}` },
      },
      model: {
        ...base.model!,
        proProbability: null as number | null,
        weightedProbability: chance,
        goalsProbability: chance,
      },
      quotes: [{ ...base.quotes[0], decimal }],
    }));
  // The first match has by far the best edge, like Marítimo – Braga on 25 December 2026.
  const strong: [number, number][] = [
    [1.9, 70],
    ...Array.from({ length: 27 }, (_, i): [number, number] => [1.2 + (i % 5) * 0.04, 78 - i / 2]),
  ];
  const ids = (combo: { legs: { selection: { fixture: { id: string } } }[] }) =>
    combo.legs.map((l) => l.selection.fixture.id);
  const most = (combos: Parameters<typeof ids>[0][]) => {
    const counts = new Map<string, number>();
    for (const id of combos.flatMap(ids)) counts.set(id, (counts.get(id) ?? 0) + 1);
    return Math.max(...counts.values());
  };

  // A wide target gives more combinations than one search can visit.
  it.each([
    ['Pro', true, 2, 3],
    ['Pro', true, 4, 6],
    ['Pro', true, 2, 20],
    ['Basis', false, 2, 3],
    ['Basis', false, 4, 6],
    ['Basis', false, 2, 20],
  ])('spreads one strong match over the proposals (%s, %s, %s–%s)', (_, pro, minOdd, maxOdd) => {
    const combos = suggestCombinations(matches(strong), 'A', now, 8, {
      limit: 9,
      diverse: true,
      rankByAssessment: true,
      rankByChance: pro,
      minOdd,
      maxOdd,
    });
    expect(combos).toHaveLength(9);
    expect(most(combos)).toBeLessThanOrEqual(3);
    combos.forEach((combo, i) => {
      expect(combo.decimal).toBeGreaterThanOrEqual(minOdd);
      expect(combo.decimal).toBeLessThanOrEqual(maxOdd);
      if (i) expect(ids(combo).filter((id) => ids(combos[i - 1]).includes(id))).toEqual([]);
    });
    expect(new Set(combos.map((c) => ids(c).sort().join())).size).toBe(9);
    // The best edge still comes first, and it keeps its share.
    if (pro) expect(ids(combos[0])).toContain('m0');
    if (pro) expect(combos.filter((c) => ids(c).includes('m0'))).toHaveLength(3);
  });

  it('repeats a match more often only when there are too few matches', () => {
    // Without the first match no combination reaches an odd of 2.
    const few: [number, number][] = [
      [1.75, 60],
      [1.18, 84],
      [1.17, 85],
      [1.16, 85],
      [1.15, 86],
    ];
    const combos = suggestCombinations(matches(few), 'A', now, 8, {
      limit: 9,
      diverse: true,
      rankByAssessment: true,
      rankByChance: true,
    });
    // Fourteen combinations exist, so there are still nine proposals.
    expect(combos).toHaveLength(9);
    expect(most(combos)).toBe(9);
    expect(new Set(combos.map((c) => ids(c).sort().join())).size).toBe(9);
  });

  it('gives the homepage three different proposals and leaves the other ranking alone', () => {
    const options = { limit: 3, rankByChance: true };
    const spread = suggestCombinations(matches(strong), 'A', now, 8, { ...options, spread: true });
    expect(spread).toHaveLength(3);
    expect(most(spread)).toBe(1);
    const plain = suggestCombinations(matches(strong), 'A', now, 8, options);
    expect(plain).toHaveLength(3);
    expect(plain.every((c) => ids(c).includes('m0'))).toBe(true);
    expect(spread[0].decimal).toBeCloseTo(plain[0].decimal);
  });
});

describe('selection on the Pro chance', () => {
  const lost = data.map((d) => ({
    ...d,
    homeHistory: d.homeHistory.map((f) => ({ ...f, homeGoals: 0, awayGoals: 0 })),
  }));
  it('keeps priced Pro markets whatever the recent form', () => {
    const strict = buildMarkets(lost, odds, 5, now, 100).selections;
    expect(strict.some((s) => s.market === 'over25')).toBe(false);
    const found = buildMarkets(lost, odds, 5, now, 0).selections;
    // Only Over 2.5 has a price here; markets without Pro or without a price are left out.
    expect(found.map((s) => s.market)).toEqual(fixtures.map(() => 'over25'));
    expect(found.every((s) => s.homeEvidence.length === 5)).toBe(true);
  });
  it('puts the highest chance of the whole combination first', () => {
    const chances = [70, 55, 80, 60];
    const selections = buildMarkets(lost, odds, 5, now, 0)
      .selections.slice(0, 4)
      .map((s, i) => ({ ...s, model: { ...s.model!, proProbability: chances[i] } }));
    const combos = suggestCombinations(selections, 'A', now, 8, {
      limit: 9,
      minOdd: 2,
      maxOdd: 3,
      rankByProbability: true,
    });
    const chance = combos.map((c) =>
      c.legs.reduce((p, l) => p * l.selection.model!.proProbability!, 1),
    );
    expect(chance[0]).toBe(80 * 70);
    expect(chance).toEqual([...chance].sort((a, b) => b - a));
  });
});
