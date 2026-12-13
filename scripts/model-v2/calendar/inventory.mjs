import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { createServer } from 'vite';
const [directory, knownAt] = process.argv.slice(2);
if (!knownAt) throw new Error('Supply archive directory and UTC snapshot time');
const competitions = [
  'uefa.champions',
  'uefa.champions_qual',
  'uefa.europa',
  'uefa.europa_qual',
  'uefa.europa.conf',
  'uefa.europa.conf_qual',
  'uefa.super_cup',
  'eng.fa',
  'eng.league_cup',
  'eng.charity',
  'esp.copa_del_rey',
  'esp.super_cup',
  'ita.coppa_italia',
  'ita.super_cup',
  'fra.coupe_de_france',
  'fra.super_cup',
  'ger.dfb_pokal',
  'ger.super_cup',
];
const server = await createServer({
  server: { middlewareMode: true, hmr: false },
  logLevel: 'error',
});
try {
  const { importScoreboard } = await server.ssrLoadModule('/scripts/model-v2/calendar/espn.ts');
  const sources = {},
    counts = {},
    unresolved = [],
    events = new Map();
  for (const slug of competitions) {
    counts[slug] = [0, 0, 0, 0];
    for (let year = 2022; year <= 2026; year++) {
      const file = slug + '-' + year + '.json';
      const bytes = await readFile(join(directory, file));
      const feed = JSON.parse(bytes);
      if (feed.events.length >= 500) throw new Error('Possible truncation ' + file);
      sources[file] = createHash('sha256').update(bytes).digest('hex');
      for (const entry of importScoreboard(feed, slug, knownAt, 1)) {
        const e = entry.event;
        const index = Number(e.season) - 2022;
        if (index < 0 || index >= 4) continue;
        const old = events.get(e.eventId);
        if (old) {
          if (JSON.stringify(old) !== JSON.stringify(entry))
            throw new Error('Conflicting ESPN event ' + e.eventId);
          continue;
        }
        events.set(e.eventId, entry);
        counts[slug][index]++;
        if (e.status !== 'finished' || !e.kickoffUtc) unresolved.push(e);
      }
    }
  }
  console.log(
    JSON.stringify({ knownAt, counts, total: events.size, unresolved, sources }, null, 2),
  );
} finally {
  await server.close();
}
