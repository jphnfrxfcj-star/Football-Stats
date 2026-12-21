import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createServer } from 'vite';
import { archiveLoad } from '../model-v2/load-comparison.mjs';
import { fixtures } from '../model-v2/evaluate.mjs';
const [csv, calendar] = process.argv.slice(2);
const vite = await createServer({
  server: { middlewareMode: true, hmr: false },
  logLevel: 'error',
});
try {
  const leagues = new Map();
  for (const league of ['E0', 'SP1', 'I1', 'F1', 'D1']) {
    const games = [];
    for (const season of ['2223', '2324', '2425', '2526']) {
      games.push(
        ...fixtures(
          await readFile(join(csv, league + '-' + season + '.csv'), 'utf8'),
          league,
          season,
        ),
      );
    }
    leagues.set(league, games);
  }
  const { lookup } = await archiveLoad(vite, calendar, leagues);
  const data = [];
  for (const [league, rows] of leagues) {
    for (const f of rows) {
      const { home, away, difference } = lookup(f.id);
      if (difference.kickoffGapHours === null || difference.europeanAway96 === null) continue;
      data.push([
        league,
        f.date,
        f.home.id,
        f.away.id,
        home.kickoffGapHours,
        away.kickoffGapHours,
        home.europeanAway96,
        away.europeanAway96,
      ]);
    }
  }
  console.log(JSON.stringify(data));
} finally {
  await vite.close();
}
