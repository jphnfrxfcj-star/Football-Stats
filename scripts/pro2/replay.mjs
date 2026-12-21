import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { createServer } from 'vite';
import { parse } from 'csv-parse/sync';
import { days, fixtures } from '../model-v2/evaluate.mjs';
import { predictStrength } from '../m3/strength.mjs';

const directory = process.argv[2];
if (!directory) throw Error('Expected CSV directory');
const vite = await createServer({
  server: { middlewareMode: true, hmr: false },
  logLevel: 'error',
});
const audit = {},
  rows = [];
const avg = (a) => a.reduce((s, n) => s + n, 0) / a.length;
const markets = ['over15', 'over25', 'btts'];
const labels = (a, b) => [+(a + b >= 2), +(a + b >= 3), +(a * b > 0)];
function form(history, id, venue, date) {
  const last = history
    .filter((m) => [m.home.id, m.away.id].includes(id))
    .slice(-20)
    .reverse();
  if (last.length < 20) return null;
  const stats = last.map((m) => {
    const home = m.home.id === id;
    const side = home ? 'home' : 'away',
      other = home ? 'away' : 'home';
    const scored = m[side + 'Goals'],
      against = m[other + 'Goals'];
    return {
      scored,
      against,
      shots: m.statistics[side].shotsOnTarget,
      allowed: m.statistics[other].shotsOnTarget,
      venue: side === venue,
      blank: +(scored === 0),
      dependent: +(scored === 0 && against >= 2),
    };
  });
  const values = (r, k) => r.map((m) => m[k]).filter(Number.isFinite);
  const rest = Math.min(14, (Date.parse(date) - Date.parse(last[0].date)) / 86400000);
  return {
    rest,
    short: +(rest <= 4),
    ...Object.fromEntries(
      ['scored', 'against', 'shots', 'allowed', 'blank', 'dependent'].flatMap((k) => {
        const all = values(stats, k),
          mean = all.length ? avg(all) : null;
        const diff = (r) => {
          const x = values(r, k);
          return x.length ? avg(x) - mean : null;
        };
        return [
          [k, mean],
          [k + 'Form', diff(stats.slice(0, 5))],
          [k + 'Venue', diff(stats.filter((s) => s.venue))],
        ];
      }),
    ),
  };
}
try {
  const { weightedMarket } = await vite.ssrLoadModule('/src/analysis/engine.ts');
  const { shadowPredictions } = await vite.ssrLoadModule('/server/model-v2/features.ts');
  const { predictM3 } = await vite.ssrLoadModule('/server/m3/predict.ts');
  for (const division of ['E0', 'SP1', 'I1', 'F1', 'D1']) {
    let history = [];
    for (let year = 15; year <= 26; year++) {
      const season = String(year) + (year + 1),
        file = division + '-' + season + '.csv';
      const bytes = await readFile(join(directory, file)),
        text = bytes.toString();
      const raw = parse(text, {
        columns: true,
        bom: true,
        skip_empty_lines: true,
        relax_column_count: true,
      }).filter((r) => r.Date);
      const games = fixtures(text, division, season).map((m) => ({
        ...m,
        id: 'free-fixture-20' + year + '-' + m.id,
        league: { id: division },
        sourceDate: m.date,
      }));
      const count =
        year === 26
          ? null
          : division === 'D1' || (division === 'F1' && year >= 23)
            ? 306
            : division === 'F1' && year === 19
              ? 279
              : 380;
      if (
        (count && games.length !== count) ||
        games.some(
          (m) =>
            m.status !== 'finished' ||
            m.homeGoals === null ||
            m.awayGoals === null ||
            m.date > '2026-12-14',
        )
      )
        throw Error(file);
      const coverage = (keys) =>
        raw.filter((r) => keys.every((k) => r[k]?.trim() && Number.isFinite(+r[k]))).length;
      const log = (audit[file] = {
        sha256: createHash('sha256').update(bytes).digest('hex'),
        games: games.length,
        shots: coverage(['HST', 'AST']),
        xg: coverage(['HxG', 'AxG']),
        eligible: 0,
      });
      history = history.filter((m) => +m.season.slice(0, 2) >= year - 4);
      for (const batch of days(games)) {
        const date = batch[0].date;
        const targets = batch.map((m) => ({
          id: m.id,
          kickoff: date + 'T12:00:00Z',
          sourceDate: date,
          league: m.league,
          home: m.home,
          away: m.away,
          status: 'scheduled',
          kickoffKnown: true,
        }));
        const asOf = date + 'T00:00:00Z';
        const prior = history.filter((m) => m.season >= '2223');
        const pro = year >= 24 ? shadowPredictions(prior, targets, asOf) : [];
        const simple = history.map((m) => ({
          date: m.date,
          home: m.home.id,
          away: m.away.id,
          homeGoals: m.homeGoals,
          awayGoals: m.awayGoals,
        }));
        if (year > 15)
          for (const [i, t] of targets.entries()) {
            const home = t.home.id,
              away = t.away.id;
            const a = form(history, home, 'home', date),
              b = form(history, away, 'away', date);
            if (!a || !b) continue;
            const recent = (id) =>
              history
                .filter((m) => [m.home.id, m.away.id].includes(id))
                .slice(-20)
                .reverse();
            const data = {
              fixture: t,
              homeHistory: recent(home),
              awayHistory: recent(away),
              h2h: history
                .filter((m) => [home, away].includes(m.home.id) && [home, away].includes(m.away.id))
                .slice(-10)
                .reverse(),
            };
            const basis = markets.map((k) => weightedMarket(data, k).probability / 100);
            const strength = predictStrength(simple, { date, home, away });
            const league = markets.map(
              (_, j) =>
                (1 + history.filter((m) => labels(m.homeGoals, m.awayGoals)[j]).length) /
                (history.length + 2),
            );
            const ref =
              year >= 24
                ? [
                    predictM3(history, t, asOf).m3_blend,
                    ...markets
                      .slice(1)
                      .map(
                        (k) => pro.find((p) => p.fixtureId === t.id && p.market === k)?.m1 ?? null,
                      ),
                  ]
                : null;
            rows.push({
              division,
              year,
              date,
              a,
              b,
              basis,
              league,
              strength,
              ref,
              y: labels(batch[i].homeGoals, batch[i].awayGoals),
            });
            log.eligible++;
          }
        history.push(...batch);
      }
      console.error(file, log.eligible);
    }
  }
  console.log(JSON.stringify({ audit, rows }));
} finally {
  await vite.close();
}
