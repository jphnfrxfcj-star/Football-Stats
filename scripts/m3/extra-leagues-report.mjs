// Chooses the coefficients on 2021/22 and 2022/23, then tests that single choice on the
// three later seasons. Usage: node scripts/m3/extra-leagues-report.mjs rows.json
import { readFile } from 'node:fs/promises';
import { fitLogistic } from '../model-v2/fit.mjs';
import { metrics } from '../model-v2/evaluate.mjs';
import { weeklyInterval } from '../model-v2/weekly-interval.mjs';

const { samples, sources, excluded } = JSON.parse(await readFile(process.argv[2], 'utf8'));
const keys = ['league', 'weighted', 'adjusted'];
const extra = ['B1', 'N1', 'P1'];
const isExtra = (r) => extra.includes(r.division);
const apply = (model, r) => {
  const z = model.scales.reduce(
    (s, { key, mean, sd }, i) => s + (model.coefficients[i] * (r[key] - mean)) / sd,
    model.intercept,
  );
  return 1 / (1 + Math.exp(-z));
};
const candidates = (rows) => ({
  pro: fitLogistic(
    rows.filter((r) => !isExtra(r)),
    keys,
  ),
  own: fitLogistic(rows.filter(isExtra), keys),
  all: fitLogistic(rows, keys),
});
const score = (rows, p) => {
  const { brier, logLoss, meanProbability } = metrics(rows.map((r) => ({ ...r, p: p(r) })));
  return { brier, logLoss, meanProbability };
};
const target = samples.filter(isExtra);
const early = candidates(samples.filter((r) => r.season < '2122'));
const choice = target.filter((r) => r.season >= '2122' && r.season < '2324');
const validation = Object.fromEntries(
  Object.entries(early).map(([k, m]) => [k, score(choice, (r) => apply(m, r)).brier]),
);
const chosen = Object.keys(validation).sort((a, b) => validation[a] - validation[b])[0];
const models = candidates(samples.filter((r) => r.season < '2324'));
const test = target.filter((r) => r.season >= '2324');
const big5 = samples.filter((r) => !isExtra(r) && r.season >= '2324');
const p = (name) => (r) => apply(models[name], r);
const groups = { all: test };
for (const key of ['division', 'season'])
  for (const v of new Set(test.map((r) => r[key]))) groups[v] = test.filter((r) => r[key] === v);
const table = Object.fromEntries(
  Object.entries(groups).map(([k, rows]) => [
    k,
    {
      n: rows.length,
      rate: rows.reduce((s, r) => s + r.y, 0) / rows.length,
      weighted: score(rows, (r) => r.weighted),
      league: score(rows, (r) => r.league),
      ...Object.fromEntries(Object.keys(models).map((m) => [m, score(rows, p(m))])),
      vsWeighted: weeklyInterval(rows, p(chosen), (r) => r.weighted),
      vsLeague: weeklyInterval(rows, p(chosen), (r) => r.league),
    },
  ]),
);
console.log(
  JSON.stringify(
    {
      validation: { n: choice.length, brier: validation, chosen },
      check: { n: big5.length, ...score(big5, p('pro')) },
      test: table,
      model: models[chosen],
      excluded,
      sources,
    },
    (_, v) => (typeof v === 'number' ? Number(v.toFixed(7)) : v),
    2,
  ),
);
