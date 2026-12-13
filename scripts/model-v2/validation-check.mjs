import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { access, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { gunzipSync } from 'node:zlib';
import { parse } from 'csv-parse/sync';
import { createServer } from 'vite';
import { trainingRows } from './training-rows.mjs';

const directory = process.argv[2];
if (!directory) throw new Error('Usage: node scripts/model-v2/validation-check.mjs CSV_DIR');
const calendar =
  process.env.MODEL_V2_CALENDAR_DIR ??
  fileURLToPath(new URL('../../../scratch/calendar/', import.meta.url));
const cutoff = '2024-12-01';
const markets = ['btts', 'over25'];
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
const fingerprint = (value) => sha256(JSON.stringify(value));
const readJSON = async (path) => JSON.parse(await readFile(path, 'utf8'));
const modelPath = new URL('../../docs/model-v2/m1/model.json', import.meta.url);
const reportPath = new URL('../../docs/model-v2/m1/report.json.gz', import.meta.url);
const { modelHash, artifact } = await readJSON(modelPath);
const frozen = JSON.parse(gunzipSync(await readFile(reportPath)).toString('utf8'));
assert.equal(fingerprint(artifact), modelHash, 'Frozen model hash');
assert.equal(frozen.modelHash, modelHash, 'Report references a different model');

const preMatchKeys = new Set([
  'league',
  'gap',
  'homeForm',
  'awayForm',
  'homeAttack',
  'awayAttack',
  'homeConceded',
  'awayConceded',
  'homeGap',
  'awayGap',
  'homeEurope',
  'awayEurope',
  'homeOnTargetFor',
  'homeOnTargetAgainst',
  'awayOnTargetFor',
  'awayOnTargetAgainst',
]);
for (const market of markets) {
  for (const [name, model] of Object.entries(artifact.markets[market].models)) {
    const keys = model.scales.map(({ key }) => key);
    if (model.kind === 'logistic') {
      assert(
        keys.every((key) => preMatchKeys.has(key)),
        `Target or unexpected scale in ${market}/${name}`,
      );
    } else {
      assert.equal(model.kind, 'poisson');
      assert.deepEqual(
        keys,
        ['attack', 'conceded'],
        `Unexpected Poisson scale in ${market}/${name}`,
      );
    }
  }
}

function csvCell(value) {
  return /[",\r\n]/.test(value) ? '"' + value.replaceAll('"', '""') + '"' : value;
}

function mutate(text) {
  const [header, ...records] = parse(text, {
    bom: true,
    skip_empty_lines: true,
    relax_column_count: true,
  });
  const col = Object.fromEntries(header.map((name, i) => [name, i]));
  const goals = ['FTHG', 'FTAG'];
  const shots = ['HS', 'AS', 'HST', 'AST'];
  assert(
    ['Date', ...goals, ...shots].every((name) => Object.hasOwn(col, name)),
    'Missing mutation column',
  );
  let scoreChanges = 0;
  let shotChanges = 0;
  for (const record of records) {
    if (!record[col.Date]) continue;
    const [day, month, year] = record[col.Date].split('/');
    const date = [
      year.length === 2 ? '20' + year : year,
      month.padStart(2, '0'),
      day.padStart(2, '0'),
    ].join('-');
    if (date < cutoff) continue;
    if (goals.every((name) => /^\d+$/.test(record[col[name]]))) {
      const total = Number(record[col.FTHG]) + Number(record[col.FTAG]);
      [record[col.FTHG], record[col.FTAG]] = total >= 3 ? ['0', '0'] : ['4', '1'];
      scoreChanges++;
    }
    for (const name of shots) {
      if (!/^\d+$/.test(record[col[name]])) continue;
      record[col[name]] = String(Number(record[col[name]]) + 100);
      shotChanges++;
    }
  }
  return {
    text: [header, ...records].map((row) => row.map(csvCell).join(',')).join('\n') + '\n',
    scoreChanges,
    shotChanges,
  };
}

await access(join(calendar, 'inventory.json')).catch(() => {
  throw new Error('Calendar archive missing at ' + calendar + '. Set MODEL_V2_CALENDAR_DIR.');
});
const work = await mkdtemp(join(tmpdir(), 'matchday-validation-'));
try {
  const changedDir = join(work, 'mutated');
  await mkdir(changedDir);
  const changes = { goals: 0, shots: 0 };
  for (const [file, hash] of Object.entries(artifact.sources)) {
    const text = new TextDecoder().decode(await readFile(join(directory, file)));
    assert.equal(sha256(text), hash, 'CSV source ' + file);
    const changed = mutate(text);
    changes.goals += changed.scoreChanges;
    changes.shots += changed.shotChanges;
    await writeFile(join(changedDir, file), changed.text);
  }
  assert(changes.goals && changes.shots, 'Mutation did not alter data');

  const server = await createServer({
    server: { middlewareMode: true, hmr: false, ws: false },
    logLevel: 'error',
  });
  const leakChecks = {};
  try {
    const { predict } = await server.ssrLoadModule('/src/analysis/v2/predict.ts');
    const original = await trainingRows(server, directory, calendar);
    const repeated = await trainingRows(server, directory, calendar);
    assert.deepEqual(original.sources, artifact.sources, 'Reconstructed CSV sources');
    assert.deepEqual(
      original.calendarSources,
      artifact.calendarSources,
      'Reconstructed calendar sources',
    );
    assert.equal(
      fingerprint(repeated),
      fingerprint(original),
      'Feature extraction changed between runs',
    );
    const mutated = await trainingRows(server, changedDir, calendar);
    for (const market of markets) {
      const rows = original.rows.filter((row) => row.market === market);
      const changedRows = new Map(
        mutated.rows.filter((row) => row.market === market).map((row) => [row.id, row]),
      );
      const models = Object.values(artifact.markets[market].models);
      let compared = 0;
      let targetLabelsChanged = 0;
      let futureShotsChanged = 0;
      let futureRatingsChanged = 0;
      for (const row of rows) {
        const changed = changedRows.get(row.id);
        assert(changed, 'Missing fixture after mutation ' + row.id);
        if (row.date > cutoff) {
          futureShotsChanged += Number(row.homeOnTargetFor !== changed.homeOnTargetFor);
          futureRatingsChanged += Number(row.gap !== changed.gap);
          continue;
        }
        // Keep only pre-match inputs, eligibility and row identifiers.
        const { y, homeGoals, awayGoals, ...inputs } = row;
        const {
          y: changedLabel,
          homeGoals: changedHome,
          awayGoals: changedAway,
          ...changedInputs
        } = changed;
        assert.deepEqual(
          changedInputs,
          inputs,
          `Future data changed ${market} inputs for ${row.id}`,
        );
        if (row.date < cutoff) {
          assert.deepEqual([changedLabel, changedHome, changedAway], [y, homeGoals, awayGoals]);
        } else {
          targetLabelsChanged += Number(y !== changedLabel);
        }
        for (const model of models) {
          assert.equal(
            predict(model, changed, market),
            predict(model, row, market),
            `Future data changed ${market} prediction for ${row.id}`,
          );
        }
        compared++;
      }
      assert(targetLabelsChanged > 0, 'No target-day labels changed for ' + market);
      assert(
        futureShotsChanged > 0 && futureRatingsChanged > 0,
        'Mutation is not reflected in later fixtures',
      );
      leakChecks[market] = {
        compared,
        targetLabelsChanged,
        futureShotsChanged,
        futureRatingsChanged,
      };
    }
  } finally {
    await server.close();
  }

  const run = promisify(execFile);
  const output = join(work, 'rebuilt');
  await run(process.execPath, [
    fileURLToPath(new URL('./train.mjs', import.meta.url)),
    resolve(directory),
    output,
    resolve(calendar),
  ]);
  const rebuiltModel = await readJSON(join(output, 'model.json'));
  const rebuiltReport = await readJSON(join(output, 'report.json'));
  assert.equal(
    fingerprint(rebuiltModel),
    fingerprint({ modelHash, artifact }),
    'Rebuilt M1 model changed',
  );
  assert.equal(fingerprint(rebuiltReport), fingerprint(frozen), 'Rebuilt M1 report changed');
  const reference = Object.fromEntries(
    markets.map((market) => [
      market,
      Object.fromEntries(
        ['2425', '2526'].map((season) => {
          const selected = artifact.markets[market].selected;
          const { common } = frozen.report[market][season].referenceFour.variants[selected];
          return [season, { selected, n: common.n, brier: common.brier, logLoss: common.logLoss }];
        }),
      ),
    ]),
  );
  console.log(
    JSON.stringify(
      {
        modelHash,
        csvSources: Object.keys(artifact.sources).length,
        calendarSources: Object.keys(artifact.calendarSources).length,
        exactModelAndReportMatch: true,
        deterministicFeatures: true,
        preMatchScalesOnly: true,
        cutoff,
        changes,
        leakChecks,
        reference,
      },
      null,
      2,
    ),
  );
} finally {
  await rm(work, { recursive: true, force: true });
}
