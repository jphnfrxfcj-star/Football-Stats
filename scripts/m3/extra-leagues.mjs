// Walk-forward inputs of the Over 1.5 part of Pro for any league, including Belgium with
// its play-offs. Usage: node scripts/m3/extra-leagues.mjs "$ARCHIVE" E0,B1 > rows.json
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { parse } from 'csv-parse/sync';
import { createServer } from 'vite';
import { days } from '../model-v2/evaluate.mjs';
import { predictStrength } from './strength.mjs';

const [directory, list = 'B1,N1,P1'] = process.argv.slice(2);
if (!directory) throw Error('Provide the historical CSV directory');
const vite = await createServer({
  server: { middlewareMode: true, hmr: false },
  logLevel: 'error',
});
const sources = {},
  samples = [],
  excluded = {};
try {
  const { weightedMarket } = await vite.ssrLoadModule('/src/analysis/engine.ts');
  for (const division of list.split(',')) {
    const played = [];
    for (let year = 16; year <= 25; year++) {
      const season = `${year}${year + 1}`,
        file = `${division}-${season}.csv`;
      const bytes = await readFile(join(directory, file));
      sources[file] = createHash('sha256').update(bytes).digest('hex');
      const games = parse(bytes.toString('latin1').replace(/^\u00ef\u00bb\u00bf/, ''), {
        columns: true,
        skip_empty_lines: true,
        relax_column_count: true,
      })
        .filter((r) => r.Div === division && r.HomeTeam && /^\d+$/.test(r.FTHG))
        .map((r) => {
          const [d, m, y] = r.Date.split('/');
          const date = `${y.length === 2 ? '20' + y : y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
          return {
            // Belgian clubs can meet at the same ground again in the play-offs.
            id: JSON.stringify([division, season, r.HomeTeam, r.AwayTeam, date]),
            date,
            kickoff: date,
            season,
            status: 'finished',
            home: { id: r.HomeTeam },
            away: { id: r.AwayTeam },
            homeGoals: Number(r.FTHG),
            awayGoals: Number(r.FTAG),
          };
        })
        .sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
      const history = played.filter((m) => Number(m.season.slice(0, 2)) >= year - 4);
      const league = history.map((m) => ({ ...m, home: m.home.id, away: m.away.id }));
      for (const batch of days(games)) {
        if (year > 16)
          for (const m of batch) {
            const includes = (r, id) => r.home.id === id || r.away.id === id;
            const [home, away] = [m.home.id, m.away.id];
            const recent = (id) =>
              history
                .filter((r) => includes(r, id))
                .slice(-20)
                .reverse();
            const homeHistory = recent(home),
              awayHistory = recent(away);
            if (Math.min(homeHistory.length, awayHistory.length) < 20) {
              excluded[file] = (excluded[file] ?? 0) + 1;
              continue;
            }
            const h2h = history
              .filter((r) => includes(r, home) && includes(r, away))
              .slice(-10)
              .reverse();
            samples.push({
              division,
              season,
              date: m.date,
              home,
              away,
              weighted:
                weightedMarket(
                  {
                    fixture: { home: m.home, away: m.away, kickoff: m.date },
                    homeHistory,
                    awayHistory,
                    h2h,
                  },
                  'over15',
                ).probability / 100,
              league:
                (league.filter((r) => r.homeGoals + r.awayGoals >= 2).length + 1) /
                (league.length + 2),
              adjusted: predictStrength(league, { date: m.date, home, away }).probability,
              y: Number(m.homeGoals + m.awayGoals >= 2),
            });
          }
        for (const m of batch) {
          played.push(m);
          history.push(m);
          league.push({ ...m, home: m.home.id, away: m.away.id });
        }
      }
    }
  }
} finally {
  await vite.close();
}
console.log(JSON.stringify({ sources, samples, excluded }));
