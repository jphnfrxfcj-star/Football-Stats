function scalesFor(rows, keys) {
  return keys.map((key) => {
    const values = rows.map((r) => r[key]);
    if (!values.every(Number.isFinite)) throw new Error('Missing training feature ' + key);
    const mean = values.reduce((a, b) => a + b, 0) / rows.length;
    const sd = Math.sqrt(values.reduce((sum, v) => sum + (v - mean) ** 2, 0) / rows.length);
    return { key, mean, sd: values.every((v) => v === values[0]) ? 1 : sd };
  });
}

const features = (r, scales) => scales.map(({ key, mean, sd }) => (r[key] - mean) / sd);
const dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0);

// Solve H d = gradient by Cholesky decomposition, using only the lower triangle.
function solve(h, d) {
  for (let i = 0; i < d.length; i++) {
    for (let j = 0; j <= i; j++) {
      for (let k = 0; k < j; k++) h[i][j] -= h[i][k] * h[j][k];
      h[i][j] = i === j ? Math.sqrt(h[i][i]) : h[i][j] / h[j][j];
    }
    for (let j = 0; j < i; j++) d[i] -= h[i][j] * d[j];
    d[i] /= h[i][i];
  }
  for (let i = d.length - 1; i >= 0; i--) {
    for (let j = i + 1; j < d.length; j++) d[i] -= h[j][i] * d[j];
    d[i] /= h[i][i];
  }
  return d;
}

// Damped Newton updates for summed negative log likelihood. Leading columns
// are unpenalized intercepts. All other coefficients have unit L2 penalty.
function fit(data, interceptCount, poisson) {
  let beta = data[0].x.map(() => 0);
  function loss(b) {
    let sum = b.slice(interceptCount).reduce((s, v) => s + (v * v) / 2, 0);
    for (const { x, y } of data) {
      const z = dot(x, b);
      sum += poisson
        ? Math.exp(z) - y * z
        : Math.max(0, z) - y * z + Math.log1p(Math.exp(-Math.abs(z)));
    }
    return sum;
  }
  for (let pass = 0; pass < 100; pass++) {
    const gradient = beta.map((v, i) => (i < interceptCount ? 0 : v));
    const h = beta.map((_, i) => beta.map((_, j) => Number(i === j && i >= interceptCount)));
    for (const { x, y } of data) {
      const z = dot(x, beta);
      const mu = poisson ? Math.exp(z) : 1 / (1 + Math.exp(-z));
      const weight = poisson ? mu : mu * (1 - mu);
      for (let i = 0; i < x.length; i++) {
        gradient[i] += (mu - y) * x[i];
        for (let j = 0; j <= i; j++) h[i][j] += weight * x[i] * x[j];
      }
    }
    if (gradient.every((v) => Math.abs(v) < 1e-8)) return beta;
    const step = solve(h, gradient);
    const current = loss(beta);
    let scale = 1;
    let next;
    do {
      next = beta.map((v, i) => v - scale * step[i]);
      if (loss(next) <= current + 1e-12 * Math.max(1, current)) break;
      scale /= 2;
      if (scale < 1e-12) throw new Error('Regression line search failed');
    } while (true);
    beta = next;
  }
  throw new Error('Regression did not converge');
}

export function fitLogistic(rows, keys) {
  if (!rows.length || !rows.every(({ y }) => y === 0 || y === 1))
    throw new Error('Expected binary outcomes');
  if (new Set(keys).size !== keys.length) throw new Error('Duplicate features');
  const scales = scalesFor(rows, keys);
  const data = rows.map((r) => ({ x: [1, ...features(r, scales)], y: r.y }));
  const [intercept, ...coefficients] = fit(data, 1, false);
  return { kind: 'logistic', intercept, scales, coefficients };
}

export function fitPoisson(rows) {
  if (!rows.length) throw new Error('Empty Poisson training set');
  const divisions = [...new Set(rows.map((r) => r.division))].sort();
  if (divisions.some((d) => typeof d !== 'string' || !d || d === '*'))
    throw new Error('Invalid division');
  const teams = rows.flatMap((r) => [
    {
      division: r.division,
      home: 1,
      attack: r.homeAttack,
      conceded: r.awayConceded,
      y: r.homeGoals,
    },
    {
      division: r.division,
      home: 0,
      attack: r.awayAttack,
      conceded: r.homeConceded,
      y: r.awayGoals,
    },
  ]);
  if (!teams.every(({ y }) => Number.isSafeInteger(y) && y >= 0)) throw new Error('Invalid goals');
  const scales = scalesFor(teams, ['attack', 'conceded']);
  const data = teams.map((r) => ({
    x: [...divisions.map((d) => Number(d === r.division)), r.home, ...features(r, scales)],
    y: r.y,
  }));
  const beta = fit(data, divisions.length, true);
  const intercepts = Object.fromEntries(divisions.map((d, i) => [d, beta[i]]));
  // Transfer to unseen competitions using the training-weighted mean log rate.
  intercepts['*'] = rows.reduce((s, r) => s + intercepts[r.division], 0) / rows.length;
  const [homeAdvantage, attack, conceded] = beta.slice(divisions.length);
  return { kind: 'poisson', intercepts, homeAdvantage, attack, conceded, scales };
}
