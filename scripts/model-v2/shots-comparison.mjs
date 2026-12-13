import { metrics } from './evaluate.mjs';
import { fitCorrection } from './form-comparison.mjs';

const onTarget = ['shotsOnTargetFor', 'shotsOnTargetAgainst'];
const total = ['shotsFor', 'shotsAgainst'];
const sides = ['home', 'away'];
const groups = ['referenceFour', 'E0', 'SP1', 'I1', 'F1', 'D1'];
const ordinary = (key) => key;
const filtered = (key) => 'withoutRedCards.' + key;
const keys = (fields, prefix = ordinary) =>
  sides.flatMap((side) => fields.map((field) => prefix(side + '.' + field)));
const shotKeys = keys(onTarget);
const allKeys = keys([...onTarget, ...total]);
const filteredKeys = keys(onTarget, filtered);

export function compareShots(samples, chosen, weeklyInterval, leagueRows) {
  const rows = samples
    .filter((r) => r.advantage === chosen.advantage)
    .map((r) => {
      const row = {
        division: r.division,
        season: r.season,
        date: r.date,
        y: r.y,
        offset: Math.log(r.league / (1 - r.league)) + chosen.slope * (r.gap - chosen.center),
      };
      for (const side of sides) {
        for (const field of [...onTarget, ...total]) {
          const key = side + '.' + field;
          row[key] = r.shotSnapshot[side][field].mean;
          row[filtered(key)] = r.shotSnapshotWithoutRedCards[side][field].mean;
        }
      }
      return row;
    });
  const completed = [...leagueRows].flatMap(([division, fixtures]) =>
    fixtures
      .filter(
        (row) =>
          row.season !== '2223' &&
          row.status === 'finished' &&
          row.homeGoals !== null &&
          row.awayGoals !== null,
      )
      .map((row) => ({ division, season: row.season })),
  );
  const forGroup = (rows, season, group) =>
    rows.filter(
      (r) =>
        (season === 'all' || r.season === season) &&
        (group === 'all' ||
          (group === 'referenceFour' ? r.division !== 'D1' : r.division === group)),
    );
  const eligible = (row, fields) => fields.every((key) => Number.isFinite(row[key]));
  const elo = (r) => 1 / (1 + Math.exp(-r.offset));
  const score = (subset, predict) => {
    const { n, brier, logLoss } = metrics(subset.map((r) => ({ p: predict(r), y: r.y })));
    return { n, brier, logLoss };
  };
  const comparison = (fields, featureSets, additionalComparison) => {
    const covered = rows.filter((r) => eligible(r, fields));
    const train = forGroup(covered, '2324', 'referenceFour');
    const models = Object.fromEntries(
      Object.entries(featureSets).map(([name, features]) => [
        name,
        train.length ? fitCorrection(train, features) : null,
      ]),
    );
    const report = {};
    for (const season of ['2425', '2526']) {
      report[season] = {};
      for (const group of groups) {
        const subset = forGroup(covered, season, group);
        const scores = { elo: score(subset, elo) };
        for (const [name, model] of Object.entries(models)) {
          if (!model) {
            scores[name] = null;
            continue;
          }
          scores[name] = {
            ...score(subset, model.predict),
            intervalVsElo: subset.length ? weeklyInterval(subset, model.predict, elo) : null,
          };
        }
        if (additionalComparison) {
          const [variant, baseline] = additionalComparison;
          const a = scores[variant];
          const b = scores[baseline];
          scores.directComparison =
            subset.length && a && b
              ? {
                  variant,
                  baseline,
                  deltaBrier: a.brier - b.brier,
                  deltaLogLoss: a.logLoss - b.logLoss,
                  interval: weeklyInterval(
                    subset,
                    models[variant].predict,
                    models[baseline].predict,
                  ),
                }
              : null;
        }
        report[season][group] = scores;
      }
    }
    return { trainingCount: train.length, models, report };
  };
  const coverage = {};
  for (const season of ['2324', '2425', '2526', 'all']) {
    coverage[season] = {};
    for (const group of ['all', ...groups]) {
      const subset = forGroup(rows, season, group);
      const n = subset.length;
      const finishedWithLabel = forGroup(completed, season, group).length;
      const available = (fields) => {
        const count = subset.filter((r) => eligible(r, fields)).length;
        return {
          n: count,
          excluded: n - count,
          fraction: n ? count / n : null,
          fractionOfFinishedWithLabel: finishedWithLabel ? count / finishedWithLabel : null,
        };
      };
      coverage[season][group] = {
        n,
        finishedWithLabel,
        excludedByB2: finishedWithLabel - n,
        shotsOnTarget: available(shotKeys),
        totalShots: available(keys(total)),
        combined: available(allKeys),
        redCardSensitivity: available([...shotKeys, ...filteredKeys]),
      };
    }
  }
  return {
    protocol: {
      warmupSeason: '2223',
      trainingSeason: '2324',
      validationSeason: '2425',
      testSeason: '2526',
      historyWindow: 10,
      minimumReported: 7,
      redCardFilter: 'Exclude known red-card matches within the fixed ten-match window.',
      coverage:
        'n is the B2 sample size. finishedWithLabel includes completed BTTS-labelled matches before B2 selection.',
      intervals: 'Paired 95% Brier intervals from 2,000 Monday–Sunday week bootstrap samples.',
    },
    coverage,
    shotsOnTarget: comparison(shotKeys, { shotsOnTarget: shotKeys }),
    totalShots: comparison(allKeys, { shotsOnTarget: shotKeys, combined: allKeys }, [
      'combined',
      'shotsOnTarget',
    ]),
    redCardSensitivity: comparison(
      [...shotKeys, ...filteredKeys],
      { shotsOnTarget: shotKeys, withoutRedCards: filteredKeys },
      ['withoutRedCards', 'shotsOnTarget'],
    ),
  };
}
