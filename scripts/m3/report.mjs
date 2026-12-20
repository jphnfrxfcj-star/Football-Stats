import { readFile } from 'node:fs/promises';
import { fitLogistic } from '../model-v2/fit.mjs';
import { metrics } from '../model-v2/evaluate.mjs';
import { weeklyInterval } from '../model-v2/weekly-interval.mjs';

const { sources, samples, examples, excluded } = JSON.parse(
  await readFile(process.argv[2], 'utf8'),
);
const train = samples.filter((r) => r.season < '2324');
const test = samples.filter((r) => r.season >= '2324');
const base = ['league', 'weighted', 'adjusted'];
const features = [...base, 'drought', 'scoreless', 'opponentOnly', 'dependency', 'weak'];
for (const r of [...samples, ...examples]) {
  r.dependency = Number(r.dependent);
  r.weak = Number(r.weakPair);
}
const models = { blend: fitLogistic(train, base), profile: fitLogistic(train, features) };
for (const r of [...test, ...examples]) {
  for (const [name, model] of Object.entries(models)) {
    const z = model.scales.reduce(
      (s, { key, mean, sd }, i) => s + (model.coefficients[i] * (r[key] - mean)) / sd,
      model.intercept,
    );
    r[name] = 1 / (1 + Math.exp(-z));
  }
}
const methods = ['weighted', 'league', 'poisson', 'raw', 'adjusted', 'blend', 'profile'];
function summarize(rows) {
  const result = { n: rows.length, hits: rows.reduce((s, r) => s + r.y, 0) };
  for (const key of methods) {
    const { meanProbability, brier, logLoss } = metrics(rows.map((r) => ({ ...r, p: r[key] })));
    result[key] = { meanProbability, brier, logLoss };
  }
  return result;
}
const groups = {
  all: test,
  dependent: test.filter((r) => r.dependent),
  weakPair: test.filter((r) => r.weakPair),
  drought: test.filter((r) => r.drought >= 3),
  opponentThree: test.filter((r) => r.opponentOnly >= 3),
};
const near75 = (r) => r.weighted >= 0.7 && r.weighted < 0.8;
for (const [name, rows] of Object.entries(groups)) groups[name + '70to80'] = rows.filter(near75);
groups.control = test.filter((r) => !r.dependent && near75(r));
for (const key of ['season', 'division'])
  for (const value of new Set(test.map((r) => r[key])))
    groups[value] = test.filter((r) => r[key] === value);
const comparisons = [
  ['adjusted', 'raw'],
  ['adjusted', 'weighted'],
  ['profile', 'blend'],
  ['blend', 'weighted'],
  ['blend', 'league'],
  ['profile', 'weighted'],
];
const intervals = Object.fromEntries(
  comparisons.map(([a, b]) => [
    a + '-' + b,
    weeklyInterval(
      test,
      (r) => r[a],
      (r) => r[b],
    ),
  ]),
);
const report = {
  train: train.length,
  excluded,
  groups: Object.fromEntries(Object.entries(groups).map(([k, v]) => [k, summarize(v)])),
  intervals,
  models,
  examples,
  sources,
};
console.log(
  JSON.stringify(report, (_, v) => (typeof v === 'number' ? Number(v.toFixed(7)) : v), 2),
);
