import { archiveLoad, compareLoad } from './load-comparison.mjs';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { createServer } from 'vite';
import { compareForm } from './form-comparison.mjs';
import { compareShots } from './shots-comparison.mjs';
import { days, evaluateMarket, fixtures, metrics } from './evaluate.mjs';

// Keep B2's league forecast as a fixed offset. The sole fitted coefficient
// measures how the size of the mismatch affects BTTS.
function predict(row, center, slope) {
  const logOdds = Math.log(row.league / (1 - row.league)) + slope * (row.gap - center);
  return 1 / (1 + Math.exp(-logOdds));
}

function fit(rows) {
  if (!rows.length) throw new Error('Empty Elo training set');
  const center = rows.reduce((sum, r) => sum + r.gap, 0) / rows.length;
  let slope = 0;
  for (let i = 0; i < 50; i++) {
    let gradient = slope,
      curvature = 1;
    for (const row of rows) {
      const x = row.gap - center;
      const p = predict(row, center, slope);
      gradient += (p - row.y) * x;
      curvature += p * (1 - p) * x * x;
    }
    const step = gradient / curvature;
    slope -= step;
    if (Math.abs(step) < 1e-10) return { center, slope };
  }
  throw new Error('Elo fit did not converge');
}

// Resample entire Monday-Sunday weeks, retaining paired predictions.
function weeklyInterval(rows, forecast, baseline) {
  const weeks = new Map();
  for (const row of rows) {
    const week = Math.floor((Date.parse(row.date) / 86400000 + 3) / 7);
    const block = weeks.get(week) ?? { n: 0, sum: 0 };
    block.n++;
    block.sum += (forecast(row) - row.y) ** 2 - (baseline(row) - row.y) ** 2;
    weeks.set(week, block);
  }
  const blocks = [...weeks.values()];
  let seed = 42;
  const draws = Array.from({ length: 2000 }, () => {
    let n = 0,
      sum = 0;
    for (let i = 0; i < blocks.length; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const block = blocks[Math.floor((seed / 2 ** 32) * blocks.length)];
      n += block.n;
      sum += block.sum;
    }
    return sum / n;
  }).sort((a, b) => a - b);
  return [draws[49], draws[1949]];
}

const directory = process.argv[2];
if (!directory) throw new Error('Supply B2 CSV directory');
const server = await createServer({
  server: { middlewareMode: true, hmr: false },
  logLevel: 'error',
});
try {
  const { leagueElo } = await server.ssrLoadModule('/src/analysis/v2/elo.ts');
  const includeForm = process.argv.includes('--form');
  const includeShots = process.argv.includes('--shots');
  const leagueShots = includeShots
    ? (await server.ssrLoadModule('/src/analysis/v2/shots.ts')).leagueShots
    : null;
  const { leagueForm } = await server.ssrLoadModule('/src/analysis/v2/form.ts');
  const engine = await server.ssrLoadModule('/src/analysis/engine.ts');
  const { goalMarketProbability } = await server.ssrLoadModule('/src/analysis/combo-assessment.ts');
  const leagueRows = new Map();
  const sources = {},
    variants = [];
  for (const division of ['E0', 'SP1', 'I1', 'F1', 'D1']) {
    const rows = [];
    for (const season of ['2223', '2324', '2425', '2526']) {
      const file = division + '-' + season + '.csv';
      const text = new TextDecoder().decode(await readFile(join(directory, file)));
      sources[file] = createHash('sha256').update(text).digest('hex');
      rows.push(...fixtures(text, division, season));
    }
    leagueRows.set(division, rows);
    const eligible = evaluateMarket(rows, 'btts', { ...engine, goalMarketProbability }).filter(
      (r) => !r.reason,
    );
    const shots = leagueShots?.(days(rows));
    const shotsWithoutRedCards = leagueShots?.(days(rows), true);
    for (const advantage of [0, 60]) {
      const snapshots = leagueElo(rows, advantage);
      const forms = includeForm ? leagueForm(days(rows), snapshots) : null;
      for (const sample of eligible) {
        const { home, away } = snapshots.get(sample.id);
        variants.push({
          ...sample,
          formSnapshot: forms?.get(sample.id),
          shotSnapshot: shots?.get(sample.id),
          shotSnapshotWithoutRedCards: shotsWithoutRedCards?.get(sample.id),
          division,
          advantage,
          gap: Math.abs(home.rating - away.rating + advantage) / 100,
        });
      }
    }
  }
  const candidates = [0, 60].map((advantage) => {
    const reference = variants.filter((r) => r.advantage === advantage && r.division !== 'D1');
    const { center, slope } = fit(reference.filter((r) => r.season === '2324'));
    const validation = metrics(
      reference
        .filter((r) => r.season === '2425')
        .map((r) => ({ p: predict(r, center, slope), y: r.y })),
    );
    return { advantage, center, slope, brier: validation.brier, n: validation.n };
  });
  const chosen = candidates[1].brier < candidates[0].brier ? candidates[1] : candidates[0];
  const report = {};
  for (const group of ['referenceFour', 'E0', 'SP1', 'I1', 'F1', 'D1']) {
    const rows = variants.filter(
      (r) =>
        r.season === '2526' &&
        r.advantage === chosen.advantage &&
        (group === 'referenceFour' ? r.division !== 'D1' : r.division === group),
    );
    const score = (fn) => {
      const { n, brier, logLoss } = metrics(rows.map((r) => ({ p: fn(r), y: r.y })));
      return { n, brier, logLoss };
    };
    const league = score((r) => r.league);
    const elo = score((r) => predict(r, chosen.center, chosen.slope));
    report[group] = {
      league,
      elo,
      delta: elo.brier - league.brier,
      interval: weeklyInterval(
        rows,
        (r) => predict(r, chosen.center, chosen.slope),
        (r) => r.league,
      ),
    };
  }
  const form = includeForm ? compareForm(variants, chosen, weeklyInterval) : undefined;
  const index = process.argv.indexOf('--load');
  const load =
    index < 0
      ? undefined
      : compareLoad(
          variants,
          chosen,
          weeklyInterval,
          await archiveLoad(server, process.argv[index + 1], leagueRows),
        );
  const shots = includeShots
    ? compareShots(variants, chosen, weeklyInterval, leagueRows)
    : undefined;
  console.log(JSON.stringify({ sources, candidates, chosen, report, form, load, shots }, null, 2));
} finally {
  await server.close();
}
