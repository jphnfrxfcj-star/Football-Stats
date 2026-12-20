import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { createServer } from 'vite';
import { parse } from 'csv-parse/sync';
import { days, fixtures } from '../model-v2/evaluate.mjs';

const directory = process.argv[2];
if (!directory) throw Error('Provide the Pro 2.0 archive');
const { audit } = JSON.parse(
  await readFile(new URL('../../docs/pro2/results.json', import.meta.url)),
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
  const xg = recent.every((f) => Number.isFinite(f.hx) && Number.isFinite(f.ax));
  return {
    scored: sum((h) => (h ? 'homeGoals' : 'awayGoals')),
    against: sum((h) => (h ? 'awayGoals' : 'homeGoals')),
    xg: xg ? sum((h) => (h ? 'hx' : 'ax')) / 10 : null,
    xga: xg ? sum((h) => (h ? 'ax' : 'hx')) / 10 : null,
    overs: recent.filter((f) => f.homeGoals + f.awayGoals >= 2).length,
  };
}
try {
  const { predictM3 } = await vite.ssrLoadModule('/server/m3/predict.ts');
  for (const division of ['I1', 'E0', 'SP1', 'F1', 'D1']) {
    let history = [];
    for (let year = 19; year <= 26; year++) {
      const season = String(year) + (year + 1),
        file = division + '-' + season + '.csv';
      const bytes = await readFile(join(directory, file));
      if (createHash('sha256').update(bytes).digest('hex') !== audit[file].sha256)
        throw Error('Archive changed: ' + file);
      const text = bytes.toString();
      const raw = parse(text, {
        columns: true,
        bom: true,
        skip_empty_lines: true,
        relax_column_count: true,
      }).filter((r) => r.Date);
      const games = fixtures(text, division, season).map((m, i) => {
        const r = raw[i];
        if (r.HomeTeam !== m.home.id || r.AwayTeam !== m.away.id) throw Error('Misaligned fixture');
        return {
          ...m,
          league: { id: division },
          id: 'free-fixture-20' + year + '-' + m.id,
          sourceDate: m.date,
          hx: r.HxG?.trim() ? +r.HxG : null,
          ax: r.AxG?.trim() ? +r.AxG : null,
        };
      });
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
          a: profile(history, home.id),
          b: profile(history, away.id),
        };
      }
      for (const batch of days(games)) {
        if (year >= 23 && batch[0].date < '2026-12-13')
          for (const m of batch) {
            const f = forecast(m.date, m.home, m.away, m.id);
            if (f) rows.push({ ...f, y: Number(m.homeGoals + m.awayGoals >= 2) });
          }
        history.push(...batch);
      }
      if (year === 26 && division === 'I1') {
        const example = forecast(
          '2026-12-20',
          { id: 'Genoa' },
          { id: 'Udinese' },
          'free-fixture-2026-example',
        );
        if (Math.abs(example.p - 0.7412474552232234) > 1e-7) throw Error('Example mismatch');
        console.error('Genoa', JSON.stringify(example));
      }
      if (year >= 23) console.error(file, rows.length);
    }
  }
  console.log(JSON.stringify(rows));
} finally {
  await vite.close();
}
