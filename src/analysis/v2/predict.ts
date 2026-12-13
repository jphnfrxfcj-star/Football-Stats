type Scale = { key: string; mean: number; sd: number };
type Market = 'btts' | 'over25';
type Row = Readonly<Record<string, unknown>>;

export type PredictionModel =
  | {
      kind: 'logistic';
      intercept: number;
      scales: readonly Scale[];
      coefficients: readonly number[];
    }
  | {
      kind: 'poisson';
      intercepts: Readonly<Record<string, number>>;
      homeAdvantage: number;
      attack: number;
      conceded: number;
      scales: readonly Scale[];
    };

type OptionalModel = PredictionModel | null | undefined;

function standardize(value: unknown, scale: Scale) {
  if (
    typeof value !== 'number' ||
    !Number.isFinite(value) ||
    !Number.isFinite(scale.mean) ||
    !Number.isFinite(scale.sd) ||
    scale.sd <= 0
  )
    return NaN;
  return (value - scale.mean) / scale.sd;
}

/** The caller supplies the logistic model trained for this particular market. */
export function predict(model: OptionalModel, row: Row, market: Market): number | null {
  if (!model || (market !== 'btts' && market !== 'over25')) return null;
  if (model.kind === 'logistic') {
    if (!Number.isFinite(model.intercept) || model.scales.length !== model.coefficients.length)
      return null;
    let z = model.intercept;
    for (const [i, scale] of model.scales.entries()) {
      if (!Number.isFinite(model.coefficients[i])) return null;
      z += model.coefficients[i] * standardize(row[scale.key], scale);
    }
    return Number.isNaN(z) ? null : 1 / (1 + Math.exp(-z));
  }

  if (model.kind !== 'poisson' || typeof row.division !== 'string' || !row.division) return null;
  const intercept = Object.hasOwn(model.intercepts, row.division)
    ? model.intercepts[row.division]
    : model.intercepts['*'];
  const [attack, conceded] = model.scales;
  if (
    attack?.key !== 'attack' ||
    conceded?.key !== 'conceded' ||
    ![intercept, model.homeAdvantage, model.attack, model.conceded].every(Number.isFinite)
  )
    return null;
  const rate = (home: boolean) =>
    Math.exp(
      intercept +
        (home ? model.homeAdvantage : 0) +
        model.attack * standardize(home ? row.homeAttack : row.awayAttack, attack) +
        model.conceded * standardize(home ? row.awayConceded : row.homeConceded, conceded),
    );
  const h = rate(true),
    a = rate(false);
  if (Number.isNaN(h + a)) return null;
  if (market === 'btts') return Math.expm1(-h) * Math.expm1(-a);
  const sum = h + a;
  // Sum P(N >= 3) directly when subtracting the lower tail would lose precision.
  if (sum < 0.1) {
    let term = (Math.exp(-sum) * sum ** 3) / 6;
    let tail = term;
    for (let k = 4; term > Number.EPSILON * tail; k++) {
      term *= sum / k;
      tail += term;
    }
    return tail;
  }
  // Beyond this bound the lower tail is smaller than half an ulp at one.
  if (sum > 50) return 1;
  return Math.max(0, 1 - Math.exp(-sum) * (1 + sum + sum ** 2 / 2));
}

export function predictWithFallback(
  preferred: OptionalModel,
  core: OptionalModel,
  row: Row,
  market: Market,
) {
  return predict(preferred, row, market) ?? predict(core, row, market);
}
