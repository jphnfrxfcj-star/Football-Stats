import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parse } from 'csv-parse/sync';
import { createServer } from 'vite';

const seasons = ['2223', '2324', '2425', '2526'];
const models = ['league', 'weighted', 'poisson', 'minimum'];

export function metrics(rows) {
  function rates(group) {
    const n = group.length;
    return {
      n,
      meanProbability: n ? group.reduce((sum, r) => sum + r.p, 0) / n : null,
      observed: n ? group.reduce((sum, r) => sum + r.y, 0) / n : null,
    };
  }
  const bins = Array.from({ length: 10 }, () => []);
  let squared = 0,
    loss = 0;
  for (const { p, y } of rows) {
    if (!Number.isFinite(p) || p < 0 || p > 1 || ![0, 1].includes(y))
      throw new Error('Invalid observation');
    squared += (p - y) ** 2;
    const clipped = Math.max(1e-6, Math.min(1 - 1e-6, p));
    loss -= y ? Math.log(clipped) : Math.log1p(-clipped);
    bins[Math.min(9, Math.floor(p * 10))].push({ p, y });
  }
  return {
    ...rates(rows),
    brier: rows.length ? squared / rows.length : null,
    logLoss: rows.length ? loss / rows.length : null,
    bins: bins.map((bin, i) => ({ lower: i / 10, ...rates(bin) })),
  };
}

// The previous day is the finest reliable time boundary in these archives.
export function* days(rows) {
  const ordered = [...rows].sort(
    (a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id),
  );
  for (let start = 0; start < ordered.length;) {
    let end = start + 1;
    while (end < ordered.length && ordered[end].date === ordered[start].date) end++;
    yield ordered.slice(start, end);
    start = end;
  }
}

export function exclusion(row) {
  if (row.status !== 'finished') return row.status;
  return row.y === null ? 'missing-label' : null;
}

export function fixtures(text, division, season, dateInId = false) {
  const records = parse(text, {
    columns: true,
    bom: true,
    skip_empty_lines: true,
    relax_column_count: true,
  });
  const score = (value) => (/^\d+$/.test(value) ? Number(value) : null);
  const ids = new Set();
  const rows = [];
  for (const r of records) {
    if (!r.Date && !r.HomeTeam && !r.AwayTeam) continue;
    const [day, month, year] = r.Date.split('/');
    const date = [
      year.length === 2 ? '20' + year : year,
      month.padStart(2, '0'),
      day.padStart(2, '0'),
    ].join('-');
    const id = JSON.stringify([
      division,
      season,
      r.HomeTeam,
      r.AwayTeam,
      ...(dateInId ? [date] : []),
    ]);
    if (
      !r.HomeTeam ||
      !r.AwayTeam ||
      r.Div !== division ||
      new Date(date).toISOString().slice(0, 10) !== date ||
      ids.has(id)
    )
      throw new Error('Invalid or duplicate fixture ' + id);
    ids.add(id);
    rows.push({
      id,
      date,
      season,
      kickoff: date,
      londonTime: r.Time,
      kickoffKnown: false,
      home: { id: r.HomeTeam },
      away: { id: r.AwayTeam },
      status: r.Status?.toLowerCase() || 'finished',
      homeGoals: score(r.FTHG),
      awayGoals: score(r.FTAG),
      halfHomeGoals: score(r.HTHG),
      halfAwayGoals: score(r.HTAG),
      statistics: {
        home: { shots: score(r.HS), shotsOnTarget: score(r.HST), redCards: score(r.HR) },
        away: { shots: score(r.AS), shotsOnTarget: score(r.AST), redCards: score(r.AR) },
      },
    });
  }
  if (!rows.length) throw new Error('Empty season ' + division + season);
  return rows;
}

function summarize(rows) {
  const excluded = {};
  for (const row of rows) if (row.reason) excluded[row.reason] = (excluded[row.reason] ?? 0) + 1;
  const common = rows.filter((r) => !r.reason);
  const scores = (group) =>
    Object.fromEntries(
      models.map((key) => [key, metrics(group.map((r) => ({ p: r[key], y: r.y })))]),
    );
  return {
    total: rows.length,
    excluded,
    coverage: rows.length ? common.length / rows.length : null,
    available: Object.fromEntries(
      models.map((key) => [
        key,
        rows.filter((r) => r.y !== null && Number.isFinite(r[key])).length,
      ]),
    ),
    common: scores(common),
    qualified80: scores(common.filter((r) => r.qualifies80)),
  };
}

export function evaluateMarket(
  rows,
  market,
  { occurrence, weightedMarket, goalMarketProbability },
) {
  const samples = [];
  const history = [];
  let successes = 0,
    observed = 0;
  const hit = (f) => occurrence(f, f.home.id, market);
  const includes = (row, id) => row.home.id === id || row.away.id === id;
  const recent = (id) => history.filter((row) => includes(row, id)).slice(0, 60);
  for (const day of days(rows)) {
    for (const f of day) {
      if (f.season === '2223') continue;
      const label = hit(f);
      const sample = {
        id: f.id,
        date: f.date,
        season: f.season,
        y: label === null ? null : Number(label),
        league: (successes + 1) / (observed + 2),
      };
      samples.push(sample);
      sample.reason = exclusion({ ...f, y: label });
      if (sample.reason) continue;
      const homeHistory = recent(f.home.id),
        awayHistory = recent(f.away.id);
      const teams = [homeHistory, awayHistory];
      if (teams.some((team) => team.length < 20)) {
        sample.reason = 'short-history';
        continue;
      }
      if (teams.some((team) => team.slice(0, 20).some((row) => hit(row) === null))) {
        sample.reason = 'missing-history-label';
        continue;
      }
      sample.qualifies80 = teams.every((team) => team.slice(0, 5).filter(hit).length >= 4);
      const fixture = {
        id: f.id,
        home: f.home,
        away: f.away,
        kickoff: f.date,
        status: 'scheduled',
      };
      const data = {
        fixture,
        homeHistory,
        awayHistory,
        h2h: history
          .filter((row) => includes(row, f.home.id) && includes(row, f.away.id))
          .slice(0, 10),
      };
      const weighted = weightedMarket(data, market).probability;
      const poisson = goalMarketProbability(data, market);
      if (Number.isFinite(weighted)) sample.weighted = weighted / 100;
      if (Number.isFinite(poisson)) sample.poisson = poisson / 100;
      if (!Number.isFinite(weighted) || !Number.isFinite(poisson)) sample.reason = 'missing-model';
      else sample.minimum = Math.min(sample.weighted, sample.poisson);
    }
    for (const f of day) {
      if (f.status !== 'finished' || f.homeGoals === null || f.awayGoals === null) continue;
      history.unshift(f);
      const label = hit(f);
      if (label !== null) {
        observed++;
        successes += Number(label);
      }
    }
  }
  return samples;
}

async function evaluate(directory, includeGermany) {
  const server = await createServer({
    server: { middlewareMode: true, hmr: false },
    logLevel: 'error',
  });
  try {
    const engine = await server.ssrLoadModule('/src/analysis/engine.ts');
    const { goalMarketProbability } = await server.ssrLoadModule(
      '/src/analysis/combo-assessment.ts',
    );
    const { comboMarkets } = await server.ssrLoadModule('/src/analysis/combinations.ts');
    const report = {
      protocol: 'Historical daily reconstruction, 2223 warm-up, rolling prior days only',
      sources: {},
      divisions: {},
      referenceFour: {},
    };
    const pooled = [];
    for (const division of ['E0', 'SP1', 'I1', 'F1', ...(includeGermany ? ['D1'] : [])]) {
      const rows = [];
      for (const season of seasons) {
        const file = division + '-' + season + '.csv';
        const text = new TextDecoder().decode(await readFile(join(directory, file)));
        report.sources[file] = createHash('sha256').update(text).digest('hex');
        rows.push(...fixtures(text, division, season));
      }
      const samples = comboMarkets.flatMap((market) =>
        evaluateMarket(rows, market, { ...engine, goalMarketProbability }).map((row) => ({
          ...row,
          market,
        })),
      );
      report.divisions[division] = bySeason(samples);
      if (division !== 'D1') pooled.push(...samples);
    }
    function bySeason(samples) {
      return Object.fromEntries(
        seasons
          .slice(1)
          .map((season) => [
            season,
            Object.fromEntries(
              comboMarkets.map((market) => [
                market,
                summarize(samples.filter((r) => r.market === market && r.season === season)),
              ]),
            ),
          ]),
      );
    }
    report.referenceFour = bySeason(pooled);
    return report;
  } finally {
    await server.close();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const directory = process.argv[2];
  if (!directory) throw new Error('Provide the audit CSV directory');
  console.log(JSON.stringify(await evaluate(directory, process.argv.includes('--d1'))));
}
