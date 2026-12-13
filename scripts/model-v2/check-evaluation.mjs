import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createServer } from 'vite';
import { days, exclusion, metrics } from './evaluate.mjs';

const json = async (path) => JSON.parse(await readFile(path, 'utf8'));
const fixtures = await json('tests/model-v2/fixtures/backtesting.json');
const scores = metrics(fixtures.metrics.rows);
for (const [key, value] of Object.entries(fixtures.metrics.expected)) {
  assert.ok(Math.abs(scores[key] - value) < 1e-10, key);
}
const { rows, alternativeOrder, expectedExclusions, expectedPriorLabelIds } = fixtures.dailyHistory;
for (const input of [rows, alternativeOrder.map((id) => rows.find((r) => r.id === id))]) {
  const prior = [],
    excluded = {},
    seen = {};
  for (const day of days(input)) {
    for (const row of day) {
      if (exclusion(row)) excluded[row.id] = exclusion(row);
      else seen[row.id] = [...prior];
    }
    prior.push(...day.filter((row) => !exclusion(row)).map((row) => row.id));
  }
  assert.deepEqual(excluded, expectedExclusions);
  assert.deepEqual(seen, expectedPriorLabelIds);
}

const server = await createServer({ server: { middlewareMode: true, hmr: false } });
try {
  const { cupHistory, scheduleCases, unknownKickoff } = await server.ssrLoadModule(
    '/tests/model-v2/fixtures/history.ts',
  );
  const { eventsAsOf, completedResultsBefore, scheduleExclusion } = await server.ssrLoadModule(
    '/scripts/model-v2/history.ts',
  );
  const { predictionSchema } = await server.ssrLoadModule('/scripts/model-v2/contracts.ts');
  for (const snapshot of cupHistory.expected) {
    const events = eventsAsOf(cupHistory.events, snapshot.asOf);
    assert.deepEqual([...events.values()], snapshot.events);
    assert.deepEqual(
      [...completedResultsBefore(cupHistory.results, events, snapshot.asOf).values()],
      snapshot.results,
    );
  }
  for (const row of scheduleCases)
    assert.equal(scheduleExclusion(row.prediction, row.event), row.expectedExclusion);
  for (const row of unknownKickoff)
    assert.equal(predictionSchema.safeParse(row.input).success, row.expectedValid);
} finally {
  await server.close();
}

function compare(actual, expected, path) {
  if (typeof expected === 'number') assert.ok(Math.abs(actual - expected) <= 1e-10, path);
  else if (expected && typeof expected === 'object') {
    assert.deepEqual(Object.keys(actual).sort(), Object.keys(expected).sort(), path);
    for (const key of Object.keys(expected)) compare(actual[key], expected[key], path + '.' + key);
  } else assert.equal(actual, expected, path);
}
const reference = await json('docs/combo-policy-audit.json');
const replay = await json(process.argv[2]);
assert.deepEqual(replay.sources, reference.sources);
compare(replay.marketResults, reference.marketResults, 'replay');
const report = await json(process.argv[3]);
for (const { url, sha256 } of reference.sources) {
  const [, season, division] = url.match(/(\d{4})\/(\w+)\.csv$/);
  assert.equal(report.sources[division + '-' + season + '.csv'], sha256);
}
for (const [market, expected] of Object.entries(reference.marketResults)) {
  for (const [season, group, section] of [
    ['2425', 'common', 'validation'],
    ['2526', 'common', 'holdout'],
    ['2526', 'qualified80', 'qualified80Holdout'],
  ]) {
    for (const model of ['league', 'weighted', 'poisson', 'minimum']) {
      const actual = report.referenceFour[season][market][group][model];
      const target = expected[section][model];
      assert.equal(actual.n, target.n);
      if (target.n)
        for (const key of ['brier', 'logLoss', 'observed'])
          compare(actual[key], target[key], [market, section, model, key].join('.'));
    }
  }
}
console.log('T1, reference replay and B2 comparison passed.');
