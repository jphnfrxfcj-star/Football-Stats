import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { competitions } from './calendar/competitions.mjs';
import { fitCorrection } from './form-comparison.mjs';
import { metrics } from './evaluate.mjs';

export async function archiveLoad(server, directory, leagueRows) {
  const { teamLoad, loadDifference } = await server.ssrLoadModule('/src/analysis/v2/load.ts');
  const { londonKickoff } = await server.ssrLoadModule('/server/providers/free-football.ts');
  const { importScoreboard } = await server.ssrLoadModule('/scripts/model-v2/calendar/espn.ts');
  const clubs = JSON.parse(await readFile(new URL('./calendar/club-ids.json', import.meta.url)));
  const history = new Map(),
    kickoffs = new Map(),
    sources = {};
  function add(team, event) {
    if (!team) throw new Error('Unmapped league team');
    if (!history.has(team)) history.set(team, new Map());
    const byId = history.get(team);
    if (byId.has(event.id)) throw new Error('Duplicate fixture ' + event.id);
    byId.set(event.id, event);
  }
  for (const [division, rows] of leagueRows) {
    for (const f of rows) {
      const { kickoff, kickoffKnown } = londonKickoff(f.date, f.londonTime);
      if (!kickoffKnown) throw new Error('Unknown league kickoff ' + f.id);
      const home = clubs[division][f.home.id],
        away = clubs[division][f.away.id];
      kickoffs.set(f.id, { home, away, kickoff });
      const base = {
        id: f.id,
        kickoffUtc: kickoff,
        status: f.status,
        european: false,
        extraTime: false,
      };
      add(home, { ...base, away: false });
      add(away, { ...base, away: true });
    }
  }
  // The K1 inventory records when the archive became available. Only retrospective
  // exposure is reconstructed here. Never use these records for planned matches.
  const manifest = JSON.parse(await readFile(join(directory, 'inventory.json')));
  const conflicts = new Set([
    '2022-10-04',
    '2023-09-21',
    '2026-01-22',
    '2022-09-08',
    '2025-10-24',
    '2025-10-23',
  ]);
  for (const slug of competitions) {
    for (let year = 2022; year <= 2026; year++) {
      const file = slug + '-' + year + '.json';
      const bytes = await readFile(join(directory, file));
      sources[file] = createHash('sha256').update(bytes).digest('hex');
      if (sources[file] !== manifest.sources[file])
        throw new Error('Calendar hash mismatch ' + file);
      const feed = JSON.parse(bytes);
      const entries = importScoreboard(feed, slug, manifest.knownAt, 1);
      for (const [i, { event: e, neutral, extraTime }] of entries.entries()) {
        if (+e.season < 2022 || +e.season > 2025) continue;
        if (!e.kickoffUtc) throw new Error('Missing calendar time ' + e.eventId);
        const european = slug.startsWith('uefa.');
        const disputed = european && conflicts.has(e.kickoffUtc.slice(0, 10));
        const final =
          feed.events[i].season.slug === 'final' ||
          slug.endsWith('super_cup') ||
          slug === 'eng.charity';
        const base = {
          id: e.eventId,
          kickoffUtc: e.kickoffUtc,
          disputed,
          status: e.status,
          european,
          extraTime,
        };
        add(e.homeId, { ...base, away: false });
        add(e.awayId, { ...base, away: neutral || final ? false : true });
      }
    }
  }
  function lookup(id) {
    const { home, away, kickoff } = kickoffs.get(id);
    const target = Date.parse(kickoff);
    function side(team) {
      const games = [...history.get(team).values()].filter(
        (e) =>
          e.id !== id &&
          Date.parse(e.kickoffUtc) < target &&
          Date.parse(e.kickoffUtc) >= target - 28 * 86400000,
      );
      // Restrict completeness to the archived competitions, with a conservative
      // same-day embargo and no spring-to-summer extrapolation.
      const uncertain = games.some(
        (e) =>
          e.disputed ||
          e.status !== 'finished' ||
          e.kickoffUtc.slice(0, 10) === kickoff.slice(0, 10),
      );
      return teamLoad(games, kickoff, kickoff, uncertain ? 'partial' : 'complete');
    }
    const h = side(home),
      a = side(away);
    return { home: h, away: a, difference: loadDifference(h, a) };
  }
  return { lookup, sources };
}

export function compareLoad(samples, chosen, interval, archive) {
  const all = samples.filter((r) => r.advantage === chosen.advantage);
  const usable = [];
  for (const r of all) {
    const { home, away, difference } = archive.lookup(r.id);
    if (difference.kickoffGapHours === null || difference.europeanAway96 === null) continue;
    usable.push({
      ...r,
      offset: Math.log(r.league / (1 - r.league)) + chosen.slope * (r.gap - chosen.center),
      homeGap: home.kickoffGapHours,
      awayGap: away.kickoffGapHours,
      homeEurope: home.europeanAway96,
      awayEurope: away.europeanAway96,
    });
  }
  const training = usable.filter((r) => r.season === '2324' && r.division !== 'D1');
  const gap = ['homeGap', 'awayGap'];
  const models = {
    elo: { predict: (r) => 1 / (1 + Math.exp(-r.offset)) },
    rest: fitCorrection(training, gap),
    europe: fitCorrection(training, [...gap, 'homeEurope', 'awayEurope']),
  };
  const report = {};
  for (const season of ['2425', '2526']) {
    report[season] = {};
    for (const group of ['referenceFour', 'E0', 'SP1', 'I1', 'F1', 'D1']) {
      const select = (r) =>
        r.season === season &&
        (group === 'referenceFour' ? r.division !== 'D1' : r.division === group);
      const rows = usable.filter(select);
      if (!rows.length) throw new Error('No common observations');
      const summary = {
        eligible: all.filter(select).length,
        n: rows.length,
        exposed: rows.filter((r) => r.homeEurope || r.awayEurope).length,
      };
      for (const [name, model] of Object.entries(models)) {
        const { brier, logLoss } = metrics(rows.map((r) => ({ p: model.predict(r), y: r.y })));
        summary[name] = { brier, logLoss };
        if (name !== 'elo')
          summary[name].intervalVsElo = interval(rows, model.predict, models.elo.predict);
      }
      summary.europe.intervalVsRest = interval(rows, models.europe.predict, models.rest.predict);
      report[season][group] = summary;
    }
  }
  return {
    protocol: 'Retrospective archive exposure only',
    trainingCount: training.length,
    models,
    report,
    sources: archive.sources,
  };
}
