import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createServer } from 'vite';
import { fixtures } from '../model-v2/evaluate.mjs';

const [directory, archivePath, predictionsPath] = process.argv.slice(2);
if (!predictionsPath) throw new Error('Provide CSV directory, price archive and Pro replay');
const archive = JSON.parse(await readFile(archivePath));
const replay = JSON.parse(await readFile(predictionsPath));
const market = 'over15';
const bookmaker = 'Historisch archief';
const bands = [
  [2, 2.5],
  [2.5, 3],
  [3, 3.5],
  [3.5, 4],
  [3, 4],
];
const matchKey = (division, date, home, away) => JSON.stringify([division, date, home, away]);
const byKey = (rows, key) => {
  const result = new Map(rows.map((row) => [key(row), row]));
  if (result.size !== rows.length) throw new Error('Duplicate archive key');
  return result;
};
const predictions = byKey(replay.predictions, (r) => matchKey(r.division, r.date, r.home, r.away));
const labels = byKey(replay.outcomes, (r) => r.id);
const prices = byKey(archive.matches, (r) => matchKey(r.division, r.date, r.home, r.away));
const vite = await createServer({
  server: { middlewareMode: true, hmr: false },
  logLevel: 'error',
});

try {
  const { buildMarkets, comboCandidates, suggestCombinations } = await vite.ssrLoadModule(
    '/src/analysis/combinations.ts',
  );
  const { comboModelEvidence, comboChance } = await vite.ssrLoadModule(
    '/src/analysis/combo-assessment.ts',
  );
  const { withProSelections } = await vite.ssrLoadModule('/src/analysis/pro.ts');
  const { canonicalClubName } = await vite.ssrLoadModule('/src/domain/club-names.ts');
  const { baseFixture, londonKickoff } = await vite.ssrLoadModule(
    '/server/providers/free-football.ts',
  );
  const { before } = await vite.ssrLoadModule('/src/domain/models.ts');
  const { occurrence } = await vite.ssrLoadModule('/src/analysis/engine.ts');

  const fixturesByDay = new Map();
  const normalization = {};
  for (const division of [...new Set(archive.matches.map((m) => m.division))].sort()) {
    let history = [];
    normalization[division] = { fallbackNames: 0, unknownKickoffs: 0 };
    for (let year = 15; year <= 25; year++) {
      const file = division + '-' + year + (year + 1) + '.csv';
      const bytes = await readFile(join(directory, file));
      if (createHash('sha256').update(bytes).digest('hex') !== archive.sha256[file])
        throw new Error('Historical source changed: ' + file);
      history = history.filter((f) => f.year >= year - 4);
      // Belgian repeated home/away pairings need a date in the parser's key.
      const rows = fixtures(
        bytes.toString(),
        division,
        String(year) + (year + 1),
        division === 'B1',
      );
      for (const row of rows) {
        const { date, home, away, londonTime } = row;
        const key = matchKey(division, date, home.id, away.id);
        const price = prices.get(key);
        if (
          year >= 23 &&
          row.status === 'finished' &&
          row.homeGoals !== null &&
          row.awayGoals !== null
        ) {
          if (!price || price.goals[0] !== row.homeGoals || price.goals[1] !== row.awayGoals)
            throw new Error('Archive join failed: ' + key);
          prices.delete(key);
        }
        let base;
        let reviewedNames = true;
        try {
          base = baseFixture(
            2000 + year,
            home.id,
            away.id,
            date,
            londonTime,
            {
              name: 'football-data.co.uk',
              url: '',
              fetchedAt: date,
            },
            division,
          );
        } catch (error) {
          if (error.code !== 'SOURCE_TEAM_UNKNOWN') throw error;
          reviewedNames = false;
          normalization[division].fallbackNames++;
          const team = ({ id }) => ({ id: 'archive:' + division + ':' + id, name: id });
          base = {
            league: { id: division },
            home: team(home),
            away: team(away),
            kickoff: date + 'T12:00:00Z',
            kickoffKnown: false,
          };
        }
        const prediction = predictions.get(key);
        if (
          prediction &&
          labels.get(prediction.id)?.y !== Number(row.homeGoals + row.awayGoals >= 2)
        )
          throw new Error('Pro replay result differs: ' + key);
        if (division !== 'B1' && year >= 23 && price && !prediction)
          throw new Error('Missing Pro replay: ' + key);
        const phase =
          division !== 'B1'
            ? 'league'
            : !archive.belgianRegularLast[year]
              ? 'unknown'
              : date <= archive.belgianRegularLast[year]
                ? 'regular'
                : 'playoffs';
        const finished = {
          ...base,
          id: key,
          sourceDate: date,
          year,
          status: row.status,
          homeGoals: row.homeGoals,
          awayGoals: row.awayGoals,
          halfHomeGoals: row.halfHomeGoals,
          halfAwayGoals: row.halfAwayGoals,
          statistics: row.statistics,
        };
        if (year >= 23 && price && date <= archive.lastPricedDay) {
          if (!base.kickoffKnown) normalization[division].unknownKickoffs++;
          const asOf = Date.parse(londonKickoff(date, '00:00', 'Europe/Brussels').kickoff);
          const earlier = before(
            history.filter((f) => f.sourceDate < date),
            new Date(asOf).toISOString(),
          );
          const includes = (f, id) => f.home.id === id || f.away.id === id;
          const fixture = {
            ...finished,
            status: 'scheduled',
            homeGoals: null,
            awayGoals: null,
            halfHomeGoals: null,
            halfAwayGoals: null,
            statistics: null,
          };
          const data = {
            fixture,
            homeHistory: earlier.filter((f) => includes(f, base.home.id)).slice(0, 60),
            awayHistory: earlier.filter((f) => includes(f, base.away.id)).slice(0, 60),
            h2h: earlier
              .filter((f) => includes(f, base.home.id) && includes(f, base.away.id))
              .slice(0, 10),
            source: 'live',
            updatedAt: new Date(asOf).toISOString(),
            warnings: [],
          };
          const row = {
            data,
            date,
            year,
            division,
            phase,
            asOf,
            goals: price.goals,
            pro: prediction?.m3_blend ?? null,
            candidate: prediction?.q_probability ?? null,
            weak: Boolean(prediction?.q_group & 1),
            qInputs: prediction?.q_inputs ?? null,
            cents: price.cents,
            reviewedNames,
            names: [home.id, away.id],
          };
          const day = fixturesByDay.get(date) ?? [];
          day.push(row);
          fixturesByDay.set(date, day);
        }
        if (row.status === 'finished' && row.homeGoals !== null && row.awayGoals !== null)
          history.push(finished);
      }
    }
  }
  if (prices.size) throw new Error('Unmatched result rows: ' + prices.size);

  const filters = { rankByChance: true, rankByAssessment: true, diverse: true, limit: 1 };
  const top = (selections, now, scale = 1, strict = false) => {
    const input =
      scale === 1
        ? selections
        : selections.map((s) => ({
            ...s,
            quotes: s.quotes.map((q) => ({ ...q, decimal: q.decimal * scale })),
          }));
    return bands.map(([minOdd, upper], index) => {
      const maxOdd = index < 3 ? upper - 1e-12 : upper;
      const [ticket] = suggestCombinations(input, bookmaker, now, 8, {
        ...filters,
        minOdd,
        maxOdd,
        requirePriceCheck: strict,
      });
      return ticket ? ticket.legs.map((l) => l.selection.fixture.id).sort() : null;
    });
  };
  const estimate = (selections, rows, model) => {
    const fixtures = Object.fromEntries(
      rows.map((r) => [r.data.fixture.id, { over15: { probability: model(r) } }]),
    );
    return withProSelections({ selections }, { fixtures }).selections;
  };
  const chance = (s) => {
    const value = comboChance([{ selection: s }], 2);
    return value === null ? null : value.probability / 100;
  };

  const days = [];
  for (const [date, rows] of [...fixturesByDay].sort(([a], [b]) => a.localeCompare(b))) {
    const now = rows[0].asOf;
    const odds = {
      kind: 'snapshot',
      source: bookmaker,
      fetchedAt: new Date(now).toISOString(),
      message: 'Unknown bookmaker and observation time',
      quotes: rows.flatMap((r) => {
        const f = r.data.fixture;
        const home = r.reviewedNames && canonicalClubName(f.home.name);
        const away = r.reviewedNames && canonicalClubName(f.away.name);
        return r.cents && home && away
          ? [
              {
                home,
                away,
                market,
                bookmaker,
                date,
                kickoff: null,
                decimal: r.cents / 100,
                updatedAt: null,
              },
            ]
          : [];
      }),
    };
    const report = buildMarkets(
      rows.map((r) => r.data),
      odds,
      5,
      now,
      100,
    );
    const standard = report.selections.filter((s) => s.market === market);
    const byId = new Map(rows.map((r) => [r.data.fixture.id, r]));
    const one = estimate(standard, rows, (r) => r.pro);
    const candidate = estimate(standard, rows, (r) => r.candidate ?? r.pro);
    const assessments = new Map(
      comboCandidates(one, bookmaker, now, 4).map((l) => [
        l.selection.fixture.id,
        l.assessment.status,
      ]),
    );
    const fromCandidate = new Map(candidate.map((s) => [s.fixture.id, s]));
    const eligible = new Map(one.map((s) => [s.fixture.id, s]));
    const fixtures = report.fixtures.map(({ fixture, quotes }) => {
      const r = byId.get(fixture.id);
      const s = eligible.get(fixture.id);
      const evidence = s?.model ?? comboModelEvidence(r.data, market, now);
      const enough = [
        [r.data.homeHistory, fixture.home.id],
        [r.data.awayHistory, fixture.away.id],
      ].every(
        ([history, id]) =>
          history.length >= 5 &&
          history.slice(0, 5).every((g) => occurrence(g, id, market) !== null),
      );
      const selectedQuote = quotes.find((q) => q.market === market);
      const fallback = chance({ model: evidence });
      return {
        id: fixture.id,
        division: r.division,
        phase: r.phase,
        names: r.names,
        clubs: [fixture.home.id, fixture.away.id],
        y: Number(r.goals[0] + r.goals[1] >= 2),
        weak: r.weak,
        qInputs: r.qInputs,
        rawPrice: r.cents,
        cents: selectedQuote ? Math.round(selectedQuote.decimal * 100) : 0,
        eligible: Boolean(s),
        minimumHits: enough
          ? Math.min(evidence.homeLast5.successes, evidence.awayLast5.successes)
          : null,
        enough,
        pro: s ? chance(s) : (r.pro ?? fallback),
        candidate: s ? chance(fromCandidate.get(fixture.id)) : (r.candidate ?? r.pro ?? fallback),
        proSource: r.pro === null ? 'basis' : 'pro',
        candidateSource: r.candidate === null ? (r.pro === null ? 'basis' : 'pro') : 'quality',
        assessment: assessments.get(fixture.id) ?? null,
      };
    });
    days.push({
      date,
      year: rows[0].year,
      fixtures,
      unavailableFixtures: rows.length - fixtures.length,
      original: top(one, now),
      updated: top(candidate, now),
      lower: top(one, now, 0.99),
      strict: top(one, now, 1, true),
    });
  }
  console.log(
    JSON.stringify({
      days,
      bands,
      normalization,
      legacy: archive.legacy,
      lastPricedDay: archive.lastPricedDay,
    }),
  );
} finally {
  await vite.close();
}
