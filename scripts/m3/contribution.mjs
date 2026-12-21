import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { createServer } from 'vite';

import { days, fixtures } from '../model-v2/evaluate.mjs';

const directory = process.argv[2];
if (!directory) throw Error('Provide the CSV archive');
const audit = JSON.parse(
  await readFile(new URL('../../docs/m3/contribution-archive.json', import.meta.url)),
);
const vite = await createServer({
  server: { middlewareMode: true, hmr: false },
  logLevel: 'error',
});
const rows = [];
function profile(history, id) {
  const recent = history.filter((f) => f.home.id === id || f.away.id === id).slice(-10);
  if (recent.length !== 10) throw Error('Missing history');
  const sum = (k) => recent.reduce((s, f) => s + f[k(f.home.id === id)], 0);
  const scores = recent.map((f) =>
    f.home.id === id ? [f.homeGoals, f.awayGoals] : [f.awayGoals, f.homeGoals],
  );
  return {
    scored: sum((h) => (h ? 'homeGoals' : 'awayGoals')),
    against: sum((h) => (h ? 'awayGoals' : 'homeGoals')),
    overs: scores.filter(([x, y]) => x + y >= 2).length,
    opponentOnly: scores.filter(([x, y]) => x === 0 && y >= 2).length,
    opponentEnough: scores.filter(([, y]) => y >= 2).length,
    both: scores.filter(([x, y]) => x > 0 && y > 0).length,
    blank: scores.filter(([x]) => x === 0).length,
  };
}
try {
  const { predictM3 } = await vite.ssrLoadModule('/server/m3/predict.ts');
  for (const division of ['I1', 'E0', 'SP1', 'F1', 'D1']) {
    let history = [];
    for (let year = 15; year <= 25; year++) {
      const season = String(year) + (year + 1),
        file = division + '-' + season + '.csv';
      const bytes = await readFile(join(directory, file));
      if (createHash('sha256').update(bytes).digest('hex') !== audit[file])
        throw Error('Archive changed: ' + file);
      const text = bytes.toString();
      const games = fixtures(text, division, season).map((m) => ({
        ...m,
        league: { id: division },
        id: 'free-fixture-20' + year + '-' + m.id,
        sourceDate: m.date,
      }));
      history = history.filter((m) => Number(m.season.slice(0, 2)) >= year - 4);
      function forecast(date, home, away, id) {
        const target = {
          id,
          league: { id: division },
          home,
          away,
          status: 'scheduled',
          sourceDate: date,
          kickoff: date + 'T12:00:00Z',
          kickoffKnown: true,
        };
        const pair = predictM3(history, target, date + 'T00:00:00Z');
        if (pair.m3_reason === 'short-history') return null;
        if (!Number.isFinite(pair.m3_blend)) throw Error(pair.m3_reason);
        return {
          date,
          division,
          year,
          p: pair.m3_blend,
          home: home.id,
          away: away.id,
          a: profile(history, home.id),
          b: profile(history, away.id),
        };
      }
      for (const batch of days(games)) {
        if (year >= 17)
          for (const m of batch) {
            const f = forecast(m.date, m.home, m.away, m.id);
            if (f) rows.push({ ...f, y: Number(m.homeGoals + m.awayGoals >= 2) });
          }
        history.push(...batch);
      }
      if (year >= 17) console.error(file, rows.length);
    }
  }
  console.log(JSON.stringify(rows));
} finally {
  await vite.close();
}
