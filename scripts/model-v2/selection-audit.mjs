import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createServer } from 'vite';
import { trainingRows } from './training-rows.mjs';
import { join } from 'node:path';
import { days, fixtures, metrics } from './evaluate.mjs';
import { weeklyInterval } from './weekly-interval.mjs';

const directory = process.argv[2];
if (!directory) throw new Error('Provide the B2 CSV directory');
const { artifact, modelHash } = JSON.parse(
  await readFile(new URL('../../docs/model-v2/m1/model.json', import.meta.url)),
);
if (createHash('sha256').update(JSON.stringify(artifact)).digest('hex') !== modelHash)
  throw new Error('Changed M1 model');
const server = await createServer({
  server: { middlewareMode: true, hmr: false },
  logLevel: 'error',
});

// Rebuild the live history filter from full prior days, including teams that
// already have five games but cannot enter the twenty-game M1 comparison.
async function historicalSelections(server, directory, sources) {
  const { buildMarkets } = await server.ssrLoadModule('/src/analysis/combinations.ts');
  const { londonKickoff } = await server.ssrLoadModule('/server/providers/free-football.ts');
  const qualified = new Map();
  const byDivision = new Map();
  for (const file of Object.keys(sources)) {
    const [division, season] = file.slice(0, -4).split('-');
    const text = new TextDecoder().decode(await readFile(join(directory, file)));
    if (createHash('sha256').update(text).digest('hex') !== sources[file])
      throw new Error('CSV changed during replay');
    if (!byDivision.has(division)) byDivision.set(division, []);
    for (const row of fixtures(text, division, season)) {
      const timing = londonKickoff(row.date, row.londonTime);
      if (!timing.kickoffKnown) throw new Error('Unknown kickoff ' + row.id);
      byDivision.get(division).push({
        ...row,
        ...timing,
        home: { ...row.home, name: row.home.id },
        away: { ...row.away, name: row.away.id },
      });
    }
  }
  for (const matches of byDivision.values()) {
    const history = [];
    for (const day of days(matches)) {
      if (['2425', '2526'].includes(day[0].season)) {
        const now = Date.parse(day[0].date);
        const input = day.map((f) => {
          const recent = (id) =>
            history.filter((r) => r.home.id === id || r.away.id === id).slice(0, 60);
          const homeHistory = recent(f.home.id);
          return {
            fixture: {
              id: f.id,
              home: f.home,
              away: f.away,
              status: 'scheduled',
              kickoff: f.kickoff,
              kickoffKnown: true,
            },
            homeHistory,
            awayHistory: recent(f.away.id),
            h2h: history
              .filter(
                (r) =>
                  (r.home.id === f.away.id && r.away.id === f.home.id) ||
                  (r.away.id === f.away.id && r.home.id === f.home.id),
              )
              .slice(0, 10),
          };
        });
        const report = buildMarkets(input, { kind: 'snapshot', quotes: [] }, 5, now, 80);
        for (const s of report.selections) {
          const values = [s.model.weightedProbability, s.model.goalsProbability];
          qualified.set(s.id, values.every(Number.isFinite) ? Math.min(...values) / 100 : null);
        }
      }
      for (const f of day) if (f.status === 'finished') history.unshift(f);
    }
  }
  return qualified;
}

function compare(rows) {
  const score = (key) => metrics(rows.map((r) => ({ p: r[key], y: r.y })));
  return {
    league: score('league'),
    minimum: score('minimum'),
    m1: score('p'),
    fallback: rows.filter((r) => r.fallback).length,
    intervalVsMinimum: rows.length
      ? weeklyInterval(
          rows,
          (r) => r.p,
          (r) => r.minimum,
        )
      : null,
  };
}
// Diagnostic only. No bookmaker observations, implied probabilities or margins.
// Split both estimates on the very same selected rows, then score the remainder.
function dailyProbability(rows, key) {
  const dates = new Map();
  for (const row of rows) {
    if (!dates.has(row.date)) dates.set(row.date, []);
    dates.get(row.date).push(row);
  }
  const top = [],
    rest = [];
  for (const day of dates.values()) {
    day.sort((a, b) => b[key] - a[key] || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
    top.push(...day.slice(0, 3));
    rest.push(...day.slice(3));
  }
  return { days: dates.size, top: compare(top), outside: compare(rest) };
}

function summarize(rows) {
  const excluded = {};
  for (const r of rows) if (r.reason) excluded[r.reason] = (excluded[r.reason] ?? 0) + 1;
  const valid = rows.filter((r) => !r.reason);
  const qualified = valid
    .filter((r) => r.qualifies80)
    .map((r) => ({ ...r, minimum: r.legacyMinimum }));
  const extra = valid.filter((r) => !r.qualifies80);
  return {
    total: rows.length,
    v1Qualified: rows.filter((r) => r.v1Qualified).length,
    excluded,
    coverage: { qualified: qualified.length / rows.length, all: valid.length / rows.length },
    qualified: compare(qualified),
    extra: compare(extra),
    all: compare(valid),
    probabilityOnly: {
      A: dailyProbability(qualified, 'minimum'),
      B: dailyProbability(qualified, 'p'),
      C: dailyProbability(valid, 'p'),
    },
  };
}
try {
  const { predict } = await server.ssrLoadModule('/src/analysis/v2/predict.ts');
  const { sources, rows } = await trainingRows(server, directory);
  if (Object.entries(artifact.sources).some(([file, hash]) => sources[file] !== hash))
    throw new Error('Different CSV archive from M1');
  const eligible = await historicalSelections(server, directory, sources);
  const report = {};
  for (const market of ['btts', 'over25']) {
    const { models, selected } = artifact.markets[market];
    const scored = rows
      .filter((r) => r.market === market && ['2425', '2526'].includes(r.season))
      .map((r) => {
        const id = r.id + ':' + market;
        const v1Qualified = eligible.has(id);
        if (r.reason) return { ...r, v1Qualified };
        if (v1Qualified !== r.qualifies80) throw new Error('History threshold mismatch ' + r.id);
        if (v1Qualified && !Number.isFinite(eligible.get(id)))
          throw new Error('Legacy probability mismatch ' + id);
        const native = predict(models[selected], r, market);
        const p = native ?? predict(models.core, r, market);
        return {
          ...r,
          // Keep the real kickoff for A. B2 uses calendar dates for H2H decay.
          legacyMinimum: eligible.get(id),
          v1Qualified,
          p,
          fallback: native === null,
          reason: p === null ? 'no-prediction' : null,
        };
      });
    report[market] = { selected };
    for (const season of ['2425', '2526']) {
      report[market][season] = {};
      for (const group of ['referenceFour', 'E0', 'SP1', 'I1', 'F1', 'D1']) {
        const subset = scored.filter(
          (r) =>
            r.season === season &&
            (group === 'referenceFour' ? r.division !== 'D1' : r.division === group),
        );
        report[market][season][group] = summarize(subset);
      }
    }
  }
  console.log(
    JSON.stringify({
      modelHash,
      protocol:
        'Daily historical reconstruction, probability ranking only, no timestamped prices, 4/5 per team',
      report,
    }),
  );
} finally {
  await server.close();
}
