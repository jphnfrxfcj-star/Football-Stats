import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { days, evaluateMarket, fixtures } from './evaluate.mjs';
import { archiveLoad } from './load-comparison.mjs';

const divisions = ['E0', 'SP1', 'I1', 'F1', 'D1'];
const seasons = ['2223', '2324', '2425', '2526'];
const markets = ['btts', 'over25'];

export async function trainingRows(server, directory, calendarDirectory) {
  const [engine, { goalMarketProbability }, { leagueElo }, { leagueForm }, { leagueShots }] =
    await Promise.all([
      server.ssrLoadModule('/src/analysis/engine.ts'),
      server.ssrLoadModule('/src/analysis/combo-assessment.ts'),
      server.ssrLoadModule('/src/analysis/v2/elo.ts'),
      server.ssrLoadModule('/src/analysis/v2/form.ts'),
      server.ssrLoadModule('/src/analysis/v2/shots.ts'),
    ]);
  const sources = {};
  const leagueRows = new Map();
  for (const division of divisions) {
    const matches = [];
    for (const season of seasons) {
      const file = division + '-' + season + '.csv';
      const text = new TextDecoder().decode(await readFile(join(directory, file)));
      sources[file] = createHash('sha256').update(text).digest('hex');
      matches.push(...fixtures(text, division, season));
    }
    leagueRows.set(division, matches);
  }
  const calendar = calendarDirectory
    ? await archiveLoad(server, calendarDirectory, leagueRows)
    : null;
  const algorithms = { ...engine, goalMarketProbability };
  const rows = [];
  for (const [division, matches] of leagueRows) {
    const elo = leagueElo(matches, 0);
    const forms = leagueForm(days(matches), elo);
    const shots = leagueShots(days(matches));
    const fixturesById = new Map(matches.map((fixture) => [fixture.id, fixture]));
    const loads = new Map();
    for (const market of markets) {
      for (const sample of evaluateMarket(matches, market, algorithms)) {
        const { id, date, season, y, reason, qualifies80, league, weighted, poisson, minimum } =
          sample;
        const { homeGoals, awayGoals } = fixturesById.get(id);
        const rating = elo.get(id);
        const form = forms.get(id);
        const shot = shots.get(id);
        if (calendar && !loads.has(id)) loads.set(id, calendar.lookup(id));
        const load = loads.get(id);
        rows.push({
          id,
          season,
          date,
          division,
          market,
          y,
          reason: reason ?? null,
          qualifies80: qualifies80 ?? null,
          league,
          weighted: weighted ?? null,
          poisson: poisson ?? null,
          minimum: minimum ?? null,
          homeGoals,
          awayGoals,
          homeAttack: form.home.attack,
          awayAttack: form.away.attack,
          homeConceded: form.home.conceded,
          awayConceded: form.away.conceded,
          gap: Math.abs(rating.home.rating - rating.away.rating) / 100,
          homeForm: form.home.form,
          awayForm: form.away.form,
          homeGap: load?.home.kickoffGapHours ?? null,
          awayGap: load?.away.kickoffGapHours ?? null,
          homeEurope: load?.home.europeanAway96 ?? null,
          awayEurope: load?.away.europeanAway96 ?? null,
          homeOnTargetFor: shot.home.shotsOnTargetFor.mean,
          homeOnTargetAgainst: shot.home.shotsOnTargetAgainst.mean,
          awayOnTargetFor: shot.away.shotsOnTargetFor.mean,
          awayOnTargetAgainst: shot.away.shotsOnTargetAgainst.mean,
        });
      }
    }
  }
  return { sources, calendarSources: calendar?.sources ?? {}, rows };
}
