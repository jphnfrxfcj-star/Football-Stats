import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createServer } from 'vite';
import { days, fixtures } from '../model-v2/evaluate.mjs';

const directory = process.argv[2];
if (!directory) throw new Error('Provide the historical CSV directory');
const manifest = JSON.parse(
  await readFile(new URL('../../docs/m3/contribution-archive.json', import.meta.url)),
);
const vite = await createServer({
  server: { middlewareMode: true, hmr: false },
  logLevel: 'error',
});
try {
  const { predictM3 } = await vite.ssrLoadModule('/server/m3/predict.ts');
  const { qualityRegistration } = await vite.ssrLoadModule('/server/m3/quality.ts');
  const predictions = [],
    outcomes = [];
  for (const division of ['I1', 'E0', 'SP1', 'F1', 'D1']) {
    let history = [];
    for (let year = 15; year <= 25; year++) {
      const season = String(year) + String(year + 1);
      const file = division + '-' + season + '.csv';
      const bytes = await readFile(join(directory, file));
      if (createHash('sha256').update(bytes).digest('hex') !== manifest[file])
        throw new Error('Archive changed: ' + file);
      const games = fixtures(bytes.toString(), division, season).map((game) => ({
        ...game,
        league: { id: division },
        id: 'free-fixture-20' + year + '-' + game.id,
        sourceDate: game.date,
      }));
      history = history.filter((game) => Number(game.season.slice(0, 2)) >= year - 4);
      for (const batch of days(games)) {
        if (year >= 17) {
          for (const game of batch) {
            const { id, home, away, date, league } = game;
            const asOf = date + 'T00:00:00Z';
            const target = {
              id,
              home,
              away,
              league,
              sourceDate: date,
              kickoff: date + 'T12:00:00Z',
              status: 'scheduled',
              kickoffKnown: true,
            };
            const pro = predictM3(history, target, asOf);
            const q = qualityRegistration(history, target, asOf, pro.m3_blend);
            predictions.push({
              id,
              division,
              year,
              date,
              home: home.id,
              away: away.id,
              market: 'over15',
              phase: 'league',
              asOf,
              timeBasis: 'day-replay',
              ...pro,
              ...q,
            });
            outcomes.push({ id, y: Number(game.homeGoals + game.awayGoals >= 2) });
          }
        }
        history.push(...batch);
      }
    }
    console.error(division, predictions.length);
  }
  console.log(JSON.stringify({ predictions, outcomes }));
} finally {
  await vite.close();
}
