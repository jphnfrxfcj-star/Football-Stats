import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createServer } from 'vite';
import { metrics } from './evaluate.mjs';
import { trainingRows } from './training-rows.mjs';
import { weeklyInterval } from './weekly-interval.mjs';

const directory = process.argv[2];
if (!directory) throw new Error('Usage: node scripts/model-v2/validation-size.mjs CSV_DIR');
const frozen = '88413f34cbb36b348728c7dca66ac063ea90f60127bc99f3cdd3a128fd5098a3';
const { artifact, modelHash } = JSON.parse(
  await readFile(new URL('../../docs/model-v2/m1/model.json', import.meta.url), 'utf8'),
);
assert.equal(modelHash, frozen);
assert.equal(createHash('sha256').update(JSON.stringify(artifact)).digest('hex'), frozen);

const effect = 0.003;
const z975 = 1.959963984540054;
const z90 = 1.2815515655446004;
const divisions = ['E0', 'SP1', 'I1', 'F1'];
const seasons = ['2425', '2526'];
const baselines = ['league', 'minimum'];

function summarize(rows) {
  const score = (key) => {
    const { brier, logLoss } = metrics(rows.map((r) => ({ p: r[key], y: r.y })));
    return { brier, logLoss };
  };
  const m1 = score('m1');
  const weeks = new Map();
  for (const r of rows) {
    const id = Math.floor((Date.parse(r.date) / 86400000 + 3) / 7);
    if (!weeks.has(id)) weeks.set(id, []);
    weeks.get(id).push(r);
  }
  assert(weeks.size > 1);
  const meanSize = rows.length / weeks.size;
  const comparisons = {};
  for (const key of baselines) {
    const reference = score(key);
    const deltaBrier = m1.brier - reference.brier;
    // The target is a match-weighted difference. Linearize the ratio of
    // total paired loss to total fixtures, allowing unequal week sizes.
    const influence = Array.from(
      weeks.values(),
      (block) =>
        block.reduce((sum, r) => sum + ((r.m1 - r.y) ** 2 - (r[key] - r.y) ** 2 - deltaBrier), 0) /
        meanSize,
    );
    const weeklySD = Math.sqrt(influence.reduce((sum, x) => sum + x * x, 0) / (weeks.size - 1));
    const activeWeeks = Math.ceil((((z975 + z90) * weeklySD) / effect) ** 2);
    comparisons[key] = {
      reference,
      deltaBrier,
      interval95: weeklyInterval(
        rows,
        (r) => r.m1,
        (r) => r[key],
      ),
      deltaLogLoss: m1.logLoss - reference.logLoss,
      weeklySD,
      activeWeeks,
      expectedMatches: Math.ceil(activeWeeks * meanSize),
    };
  }
  // Both comparisons must pass. At 90% marginal power the union bound
  // gives at least 80% joint power under the planning assumptions.
  const activeWeeks = Math.max(...baselines.map((key) => comparisons[key].activeWeeks));
  return {
    n: rows.length,
    weeks: weeks.size,
    meanSize,
    fallback: rows.filter((r) => r.fallback).length,
    m1,
    comparisons,
    required: { activeWeeks, expectedMatches: Math.ceil(activeWeeks * meanSize) },
  };
}

const server = await createServer({
  server: { middlewareMode: true, hmr: false },
  logLevel: 'error',
});
try {
  const { predict } = await server.ssrLoadModule('/src/analysis/v2/predict.ts');
  const { sources, rows } = await trainingRows(server, directory);
  assert.deepEqual(sources, artifact.sources);
  const markets = {};
  for (const market of ['btts', 'over25']) {
    const { selected, models } = artifact.markets[market];
    const population = rows.filter(
      (r) => r.market === market && divisions.includes(r.division) && seasons.includes(r.season),
    );
    const paired = population
      .filter((r) => !r.reason)
      .map((r) => {
        const native = predict(models[selected], r, market);
        const m1 = native ?? predict(models.core, r, market);
        assert(Number.isFinite(m1), 'Missing M1 prediction for ' + r.id);
        return { ...r, m1, fallback: native === null };
      });
    markets[market] = {
      selected,
      total: population.length,
      pooled: summarize(paired),
      bySeason: Object.fromEntries(
        seasons.map((s) => [s, summarize(paired.filter((r) => r.season === s))]),
      ),
    };
  }
  console.log(
    JSON.stringify(
      {
        modelHash,
        matchedCsvHashes: Object.keys(sources).length,
        design: {
          divisions,
          seasons,
          primary: 'btts',
          effect,
          confidence: 0.95,
          powerPerComparison: 0.9,
          bootstrapWeeks: { draws: 2000, seed: 42 },
        },
        markets,
      },
      null,
      2,
    ),
  );
} finally {
  await server.close();
}
