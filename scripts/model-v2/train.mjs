import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createServer } from 'vite';
import { metrics } from './evaluate.mjs';
import { weeklyInterval } from './weekly-interval.mjs';
import { fitLogistic, fitPoisson } from './fit.mjs';
import { trainingRows } from './training-rows.mjs';

const [directory, output, calendar] = process.argv.slice(2);
if (!directory || !output)
  throw new Error('Usage: node scripts/model-v2/train.mjs CSV_DIR OUTPUT_DIR [CALENDAR_DIR]');
const hash = (value) => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const baselines = ['league', 'weighted', 'poisson', 'minimum'];
const form = ['homeForm', 'awayForm'];
const attack = ['homeAttack', 'awayAttack', 'homeConceded', 'awayConceded'];
const shots = ['homeOnTargetFor', 'homeOnTargetAgainst', 'awayOnTargetFor', 'awayOnTargetAgainst'];
const load = ['homeGap', 'awayGap', 'homeEurope', 'awayEurope'];
const blocks = {
  core: [],
  elo: ['gap'],
  form: [...form, ...attack],
  shots,
  combined: ['gap', ...form, ...attack, ...shots],
};
if (calendar) blocks.load = load;
const complete = (row, keys) => keys.every((key) => Number.isFinite(row[key]));
const groupRows = (rows, group) =>
  rows.filter((r) => (group === 'referenceFour' ? r.division !== 'D1' : r.division === group));
function fitVariants(training) {
  const models = {},
    counts = {};
  for (const [name, block] of Object.entries(blocks)) {
    const fields = ['league', ...block];
    const usable = training.filter((r) => complete(r, fields));
    counts[name] = usable.length;
    if (usable.length) models[name] = fitLogistic(usable, fields);
  }
  const goals = training.filter((r) => complete(r, attack));
  counts.goalRates = goals.length;
  if (goals.length) models.goalRates = fitPoisson(goals);
  if (!models.core) throw new Error('Missing core model');
  return { models, counts };
}

function summarize(rows, names) {
  const excluded = {};
  for (const r of rows) if (r.reason) excluded[r.reason] = (excluded[r.reason] ?? 0) + 1;
  const common = rows.filter((r) => !r.reason);
  const scores = (subset, key) => metrics(subset.map((r) => ({ p: r.predictions[key], y: r.y })));
  const variants = {};
  for (const key of names) {
    const available = common.filter((r) => Number.isFinite(r.predictions[key]));
    const native = available.filter((r) => !r.fallback.includes(key));
    const result = {
      available: available.length,
      missing: common.length - available.length,
      fallback: available.length - native.length,
      common: scores(available, key),
      qualified80: scores(
        available.filter((r) => r.qualifies80),
        key,
      ),
    };
    if (native.length !== common.length) {
      result.native = {
        model: scores(native, key),
        core: scores(native, 'core'),
        league: scores(native, 'league'),
      };
    }
    variants[key] = result;
  }
  return {
    total: rows.length,
    excluded,
    n: common.length,
    coverage: rows.length ? common.length / rows.length : null,
    variants,
  };
}

function runMarket(rows, market, { predict, predictWithFallback }) {
  const subset = rows.filter((r) => r.market === market);
  const training = groupRows(subset, 'referenceFour').filter(
    (r) => r.season === '2324' && !r.reason,
  );
  const { models, counts } = fitVariants(training);
  const restored = JSON.parse(JSON.stringify(models));
  const names = [...baselines, ...Object.keys(models)];
  const report = {};
  let selected;
  for (const season of ['2324', '2425', '2526']) {
    const scored = subset
      .filter((r) => r.season === season)
      .map((r) => {
        if (r.reason) return r;
        const predictions = Object.fromEntries(baselines.map((key) => [key, r[key]]));
        const fallback = [];
        for (const [name, model] of Object.entries(models)) {
          const native = predict(model, r, market);
          if (native === null) fallback.push(name);
          const p = predictWithFallback(restored[name], restored.core, r, market);
          if (p !== (native ?? predict(models.core, r, market)))
            throw new Error('Model serialization mismatch');
          if (!Number.isFinite(p)) throw new Error('Missing core probability for ' + r.id);
          predictions[name] = p;
        }
        return { ...r, predictions, fallback };
      });
    const groups = {};
    for (const group of ['referenceFour', 'E0', 'SP1', 'I1', 'F1', 'D1']) {
      groups[group] = summarize(groupRows(scored, group), names);
    }
    report[season] = groups;
    const pool = groupRows(scored, 'referenceFour').filter((r) => !r.reason);
    if (!pool.length) throw new Error('Empty reference season ' + season);
    if (season === '2425') {
      // Only pre-match features are candidates. K2 is a retrospective reconstruction.
      const candidates = Object.keys(models).filter((key) => key !== 'load');
      const score = (key) => groups.referenceFour.variants[key].common.brier;
      selected = candidates.reduce((a, b) => (score(b) < score(a) ? b : a));
    }
    if (season !== '2324') {
      for (const key of Object.keys(models)) {
        const variant = groups.referenceFour.variants[key];
        variant.intervalVsLeague = weeklyInterval(
          pool,
          (r) => r.predictions[key],
          (r) => r.league,
        );
        variant.intervalVsMinimum = weeklyInterval(
          pool,
          (r) => r.predictions[key],
          (r) => r.minimum,
        );
      }
    }
  }
  return { report, parameters: { selected, counts, models } };
}

const server = await createServer({
  server: { middlewareMode: true, hmr: false },
  logLevel: 'error',
});
try {
  const runtime = await server.ssrLoadModule('/src/analysis/v2/predict.ts');
  const { sources, calendarSources, rows } = await trainingRows(server, directory, calendar);
  const artifact = {
    version: 1,
    training: '2324',
    validation: '2425',
    sources,
    calendarSources,
    markets: {},
  };
  const report = {};
  for (const market of ['btts', 'over25']) {
    const result = runMarket(rows, market, runtime);
    report[market] = result.report;
    artifact.markets[market] = result.parameters;
  }
  const modelHash = hash(artifact);
  await mkdir(output, { recursive: true });
  await writeFile(
    join(output, 'model.json'),
    JSON.stringify({ modelHash, artifact }, null, 2) + '\n',
  );
  await writeFile(join(output, 'report.json'), JSON.stringify({ modelHash, report }) + '\n');
  console.log(modelHash);
} finally {
  await server.close();
}
