import { readFileSync as read } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'csv-parse/sync';
import { createServer } from 'vite';
import { days, fixtures } from '../model-v2/evaluate.mjs';
import { createHash } from 'node:crypto';
const audit = JSON.parse(read('docs/m3/contribution-archive.json'));
const vite = await createServer({
  server: { middlewareMode: true, hmr: false },
  logLevel: 'error',
});
const rows = [];
try {
  const { shadowPredictions } = await vite.ssrLoadModule('/server/model-v2/features.ts');
  for (const division of ['D1', 'E0', 'F1', 'SP1', 'I1']) {
    const history = [];
    for (let year = 22; year <= 25; year++) {
      const season = '' + year + (year + 1),
        file = division + '-' + season + '.csv',
        data = read(join(process.argv[2], file));
      if (createHash('sha256').update(data).digest('hex') !== audit[file]) throw Error(file);
      const raw = parse(data, {
        columns: true,
        bom: true,
        relax_column_count: true,
        skip_empty_lines: true,
      }).filter((r) => r.Date);
      const games = fixtures(data.toString(), division, season).map((f, i) => {
        if (f.home.id !== raw[i].HomeTeam || f.away.id !== raw[i].AwayTeam) throw Error(file);
        return {
          ...f,
          league: { id: division },
          sourceDate: f.date,
          odd: Number(raw[i]['B365>2.5']),
        };
      });
      for (const batch of days(games)) {
        if (year >= 24) {
          const date = batch[0].date;
          const recent = (id) =>
            history
              .filter((f) => f.home.id === id || f.away.id === id)
              .slice(-10)
              .filter((f) => f.homeGoals + f.awayGoals >= 3).length;
          const targets = batch.map(({ id, league, home, away }) => ({
            id,
            league,
            home,
            away,
            status: 'scheduled',
            sourceDate: date,
            kickoff: date + 'T12:00:00Z',
            kickoffKnown: true,
          }));
          const forecasts = shadowPredictions(history, targets, date + 'T00:00:00Z').filter(
            (p) => p.market === 'over25',
          );
          for (const f of batch) {
            const p = forecasts.find((p) => p.fixtureId === f.id);
            rows.push({
              date,
              division,
              home: f.home.id,
              away: f.away.id,
              odd: f.odd,
              pro: p.m1,
              basis: p.weighted,
              rate: Math.min(recent(f.home.id), recent(f.away.id)),
              score: [f.homeGoals, f.awayGoals],
            });
          }
        }
        history.push(...batch);
      }
      console.error(file, rows.length);
    }
  }
  console.log(JSON.stringify(rows));
} finally {
  await vite.close();
}
