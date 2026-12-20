import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { createServer } from 'vite';
import { days, fixtures } from '../model-v2/evaluate.mjs';
import { predictStrength } from './strength.mjs';

const directory = process.argv[2];
if (!directory) throw Error('Provide the historical CSV directory');
const vite = await createServer({
  server: { middlewareMode: true, hmr: false },
  logLevel: 'error',
});
const sources = {},
  samples = [],
  examples = [],
  excluded = {};
try {
  const { weightedMarket } = await vite.ssrLoadModule('/src/analysis/engine.ts');
  const { goalMarketProbability } = await vite.ssrLoadModule('/src/analysis/combo-assessment.ts');
  const { teamProfile, classifyProfile } = await vite.ssrLoadModule(
    '/src/analysis/over15-profile.ts',
  );
  for (const division of ['SP1', 'I1', 'E0', 'F1', 'D1']) {
    const played = [];
    for (let year = 16; year <= 26; year++) {
      if (year === 26 && !['SP1', 'I1'].includes(division)) continue;
      const season = String(year) + (year + 1);
      const file = division + '-' + season + '.csv';
      const bytes = await readFile(join(directory, file));
      sources[file] = createHash('sha256').update(bytes).digest('hex');
      // The two examples use the same archived cutoff even if a newer CSV is supplied.
      const games = fixtures(bytes.toString(), division, season).filter(
        (game) => year < 26 || game.date <= '2026-12-14',
      );
      if (year < 26) {
        const count =
          division === 'D1' || (division === 'F1' && year >= 23)
            ? 306
            : division === 'F1' && year === 19
              ? 279
              : 380;
        if (games.length !== count) throw Error(file + ' ' + games.length);
      }
      const history = played.filter((m) => Number(m.season.slice(0, 2)) >= year - 4);
      const simple = (m) => ({
        date: m.date,
        home: m.home.id,
        away: m.away.id,
        homeGoals: m.homeGoals,
        awayGoals: m.awayGoals,
      });
      const league = history.map(simple);
      const target = division === 'SP1' ? ['Getafe', 'Levante'] : ['Genoa', 'Udinese'];
      if (year === 26)
        games.push({
          date: '2026-12-20',
          home: { id: target[0] },
          away: { id: target[1] },
          id: 'example',
        });
      for (const batch of days(games)) {
        if (year > 16)
          for (const m of batch) {
            if (year === 26 && m.id !== 'example') continue;
            const includes = (row, id) => row.home.id === id || row.away.id === id;
            const [home, away] = [m.home.id, m.away.id];
            const recent = (id) =>
              history
                .filter((row) => includes(row, id))
                .slice(-20)
                .reverse();
            const homeHistory = recent(home),
              awayHistory = recent(away);
            if (Math.min(homeHistory.length, awayHistory.length) < 20) {
              excluded[season] = (excluded[season] ?? 0) + 1;
              continue;
            }
            const data = {
              fixture: { home: m.home, away: m.away, kickoff: m.date },
              homeHistory,
              awayHistory,
              h2h: history
                .filter((row) => includes(row, home) && includes(row, away))
                .slice(-10)
                .reverse(),
            };
            const profile = (rows, id) =>
              teamProfile(
                rows.map((r) =>
                  r.home.id === id
                    ? { scored: r.homeGoals, conceded: r.awayGoals }
                    : { scored: r.awayGoals, conceded: r.homeGoals },
                ),
              );
            const a = profile(homeHistory, home),
              b = profile(awayHistory, away);
            const forecast = { date: m.date, home, away };
            const strength = predictStrength(league, forecast);
            const row = {
              division,
              season,
              date: m.date,
              weighted: weightedMarket(data, 'over15').probability / 100,
              poisson: goalMarketProbability(data, 'over15') / 100,
              league:
                (league.filter((r) => r.homeGoals + r.awayGoals >= 2).length + 1) /
                (league.length + 2),
              raw: predictStrength(league, forecast, { adjustOpponents: false }).probability,
              adjusted: strength.probability,
              ...classifyProfile(a, b),
              drought: Math.max(a.drought, b.drought),
              scoreless: Math.max(a.scoreless, b.scoreless),
              opponentOnly: Math.max(a.opponentOnly, b.opponentOnly),
            };
            if (year === 26) examples.push({ ...row, home, away, a, b, strength });
            else samples.push({ ...row, y: Number(m.homeGoals + m.awayGoals >= 2) });
          }
        for (const m of batch) {
          if (m.id === 'example') continue;
          if (m.status !== 'finished' || m.homeGoals === null || m.awayGoals === null)
            throw Error('Missing outcome ' + m.id);
          played.push(m);
          history.push(m);
          league.push(simple(m));
        }
      }
    }
  }
} finally {
  await vite.close();
}
console.log(JSON.stringify({ sources, samples, examples, excluded }));
