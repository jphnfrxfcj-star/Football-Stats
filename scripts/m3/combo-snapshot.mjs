import { readFileSync as read } from 'node:fs';
import { join } from 'node:path';
import { createServer } from 'vite';
const [folder, ...boards] = process.argv.slice(2);
const vite = await createServer({
  server: { middlewareMode: true, hmr: false },
  logLevel: 'error',
});
try {
  const { normalizeCsv } = await vite.ssrLoadModule('/server/providers/free-football.ts');
  const { predictM3 } = await vite.ssrLoadModule('/server/m3/predict.ts');
  const { qualityRegistration } = await vite.ssrLoadModule('/server/m3/quality.ts');
  const histories = new Map(),
    rows = [];
  for (const board of boards) {
    for (const { fixture: f, markets } of JSON.parse(read(board)).matches) {
      const market = markets.find((m) => m.key === 'over15');
      const q = market?.quotes.find(
        (q) =>
          q.bookmaker === 'Unibet België' &&
          q.market === 'over15' &&
          q.home === f.home.name &&
          q.away === f.away.name &&
          Date.parse(q.kickoff) === Date.parse(f.kickoff),
      );
      if (!q || !(Date.parse(q.observedAt) < Date.parse(f.kickoff)) || f.status !== 'scheduled')
        continue;
      const division = f.league.refs.find((r) => r.provider === 'free-football').externalId;
      if (!histories.has(division)) {
        const history = [22, 23, 24, 25, 26].flatMap((y) => {
          const file = division + '-' + y + (y + 1) + '.csv';
          return normalizeCsv(
            { text: read(join(folder, file), 'utf8'), fetchedAt: q.observedAt },
            2000 + y,
            file,
            false,
            division,
          );
        });
        histories.set(division, history);
      }
      const history = histories
        .get(division)
        .filter((m) => m.sourceDate < q.observedAt.slice(0, 10));
      const pro = predictM3(history, f, q.observedAt).m3_blend;
      const candidate = qualityRegistration(history, f, q.observedAt, pro).q_probability;
      const rate = Math.min(
        ...[market.homeRecent, market.awayRecent].map((s) => (s.total === 10 ? s.successes : 0)),
      );
      rows.push({
        date: q.date,
        division,
        home: q.home,
        away: q.away,
        id: f.id,
        kickoff: f.kickoff,
        observed: q.observedAt,
        odd: q.decimal,
        rate,
        pro,
        candidate,
      });
    }
  }
  console.log(JSON.stringify(rows));
} finally {
  await vite.close();
}
