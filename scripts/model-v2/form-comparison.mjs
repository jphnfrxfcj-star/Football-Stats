import { metrics } from './evaluate.mjs';

// Learn an additive correction to the frozen Elo log odds on training rows only.
export function fitCorrection(rows, keys) {
  const scales = keys.map((key) => {
    const mean = rows.reduce((s, r) => s + r[key], 0) / rows.length;
    const sd = Math.sqrt(rows.reduce((s, r) => s + (r[key] - mean) ** 2, 0) / rows.length);
    return { key, mean, sd: sd || 1 };
  });
  const features = (row) => scales.map(({ key, mean, sd }) => (row[key] - mean) / sd);
  const training = rows.map((row) => ({ x: features(row), logit: row.offset, y: row.y }));
  const coefficients = keys.map(() => 0);
  for (let pass = 0; pass < 500; pass++) {
    let change = 0;
    for (let j = 0; j < keys.length; j++) {
      let gradient = coefficients[j],
        curvature = 1;
      for (const row of training) {
        const p = 1 / (1 + Math.exp(-row.logit));
        gradient += (p - row.y) * row.x[j];
        curvature += p * (1 - p) * row.x[j] ** 2;
      }
      const step = gradient / curvature;
      coefficients[j] -= step;
      for (const row of training) row.logit -= step * row.x[j];
      change = Math.max(change, Math.abs(step));
    }
    if (change < 1e-9) {
      return {
        scales,
        coefficients,
        predict(row) {
          const logit = features(row).reduce((s, x, i) => s + x * coefficients[i], row.offset);
          return 1 / (1 + Math.exp(-logit));
        },
      };
    }
  }
  throw new Error('Form fit did not converge');
}

export function compareForm(samples, chosen, weeklyInterval) {
  const rows = samples
    .filter((r) => r.advantage === chosen.advantage)
    .map((r) => {
      const { home, away } = r.formSnapshot;
      const values = {
        homeForm: home.form,
        awayForm: away.form,
        homeFlat: home.flat,
        awayFlat: away.flat,
        homeAttack: home.attack,
        awayAttack: away.attack,
        homeConceded: home.conceded,
        awayConceded: away.conceded,
      };
      if (!Object.values(values).every(Number.isFinite))
        throw new Error('Incomplete form for ' + r.id);
      return {
        ...r,
        ...values,
        offset: Math.log(r.league / (1 - r.league)) + chosen.slope * (r.gap - chosen.center),
      };
    });
  const train = rows.filter((r) => r.season === '2324' && r.division !== 'D1');
  const form = ['homeForm', 'awayForm'];
  const models = {
    elo: { predict: (r) => 1 / (1 + Math.exp(-r.offset)) },
    flat: fitCorrection(train, ['homeFlat', 'awayFlat']),
    form: fitCorrection(train, form),
    full: fitCorrection(train, [
      ...form,
      'homeAttack',
      'awayAttack',
      'homeConceded',
      'awayConceded',
    ]),
  };
  const report = {};
  for (const season of ['2425', '2526']) {
    report[season] = {};
    for (const group of ['referenceFour', 'E0', 'SP1', 'I1', 'F1', 'D1']) {
      const subset = rows.filter(
        (r) =>
          r.season === season &&
          (group === 'referenceFour' ? r.division !== 'D1' : r.division === group),
      );
      const scores = {};
      for (const [name, model] of Object.entries(models)) {
        const { n, brier, logLoss } = metrics(subset.map((r) => ({ p: model.predict(r), y: r.y })));
        scores[name] = { n, brier, logLoss };
        if (name !== 'elo')
          scores[name].intervalVsElo = weeklyInterval(subset, model.predict, models.elo.predict);
      }
      report[season][group] = scores;
    }
  }
  return { trainingCount: train.length, models, report };
}
