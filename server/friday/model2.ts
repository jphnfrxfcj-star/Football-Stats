import model from './model2.json';
import seed from './state2.json';
import {
  features,
  leagues,
  logit,
  sides,
  sigmoid,
  tree,
  type League,
  type Match,
  type Prediction,
  type Side,
} from './model';

/** Closing price model 2: version 1 plus what earlier closing odds say about both teams. */
export const version2 = model.version;
type Team = {
  att: number;
  dfn: number;
  n: number;
  drift: number[];
  luck: number[];
  last: number[];
  s: number[];
  w: number[];
  home: number[];
  away: number[];
};
export type Market = { base: number[]; trend: number[]; teams: Record<string, Team> };

const value = (n: number | null) => n ?? NaN;
const unpack = (row: (number | null)[]): Team => {
  const v = row.map(value);
  return {
    att: v[0],
    dfn: v[1],
    n: v[2],
    drift: v.slice(3, 6),
    luck: v.slice(6, 9),
    last: v.slice(9, 11),
    s: v.slice(11, 17),
    w: v.slice(17, 20),
    home: v.slice(20, 23),
    away: v.slice(23, 26),
  };
};
const fresh = (): Team => ({
  att: 0,
  dfn: 0,
  n: 0,
  drift: [0, 0, 0],
  luck: [0, 0, 0],
  last: [NaN, NaN],
  s: [0, 0, 0, 0, 0, 0],
  w: [0, 0, 0],
  home: [0, 0, 0],
  away: [0, 0, 0],
});
const decays = [2, 5, 15].map((half) => 0.5 ** (1 / half));
const chances = (odds: (number | undefined)[]) => {
  const q = odds.map((o) => 1 / (o ?? NaN));
  const total = q.reduce((a, b) => a + b, 0);
  return q.map((v) => v / total);
};
/** Chances without margin (power method): favourites are not underestimated. */
export function fair(odds: (number | undefined)[]) {
  const q = odds.map((o) => 1 / (o ?? NaN));
  if (!q.every(Number.isFinite)) return q.map(() => NaN);
  let low = 0.5,
    high = 2;
  for (let i = 0; i < 45; i++) {
    const middle = (low + high) / 2;
    if (q.reduce((s, v) => s + v ** middle, 0) > 1) low = middle;
    else high = middle;
  }
  return q.map((v) => v ** ((low + high) / 2));
}

const clip = (x: number, low = 0.05, high = 8) => Math.min(high, Math.max(low, x));
function poisson(home: number, away: number) {
  let h = Math.exp(-home),
    a = Math.exp(-away),
    belowHome = 0,
    belowAway = 0,
    lead = 0;
  for (let k = 0; k < 13; k++) {
    if (k) {
      h *= home / k;
      a *= away / k;
    }
    lead += h * belowAway - a * belowHome;
    belowHome += h;
    belowAway += a;
  }
  const t = home + away;
  return [lead, 1 - Math.exp(-t) * (1 + t + (t * t) / 2)];
}
/** Log of the expected goals behind a win difference and an Over 2.5 chance. */
export function expectedGoals(lead: number, over: number) {
  if (!Number.isFinite(lead) || !Number.isFinite(over)) return [NaN, NaN];
  let t = 2.6,
    s = 0;
  const h = 1e-4;
  const at = (total: number, gap: number) =>
    poisson(clip((total + gap) / 2), clip((total - gap) / 2));
  for (let i = 0; i < 25; i++) {
    const [f, g] = at(t, s),
      [f1, g1] = at(t + h, s),
      [f2, g2] = at(t, s + h);
    const a = (f1 - f) / h,
      b = (f2 - f) / h,
      c = (g1 - g) / h,
      q = (g2 - g) / h;
    let det = a * q - b * c;
    if (Math.abs(det) < 1e-6) det = 1e-6;
    const x = lead - f,
      y = over - g;
    t = clip(t + clip((q * x - b * y) / det, -0.5, 0.5), 0.8, 7);
    s = clip(s + clip((a * y - c * x) / det, -0.5, 0.5), -5, 5);
  }
  return [Math.log(clip((t + s) / 2)), Math.log(clip((t - s) / 2))];
}
function marketGoals(m: Match, closing: boolean) {
  const read = (group: string[]) => {
    const early = chances(group.map((o) => m.prices['Avg' + o]));
    if (!closing) return early;
    const late = chances(group.map((o) => m.prices['AvgC' + o]));
    return Number.isFinite(late[0]) ? late : early;
  };
  const one = read(['H', 'D', 'A']);
  return expectedGoals(one[0] - one[2], read(['>2.5', '<2.5'])[0]);
}

const mix = (old: number[], u: number, v: number) => [
  old[0] * 0.8 + 0.2 * u,
  old[1] * 0.8 + 0.2 * v,
  old[2] * 0.95 + 0.05 * (u - v),
];

/** Market view before `before`: stored seasons plus this season's finished matches. */
export function replayMarket(division: string, season: Match[], before: string): Market {
  const start = (
    seed.leagues as unknown as Record<
      string,
      { base: number[]; trend: number[]; teams: Record<string, (number | null)[]> }
    >
  )[division];
  const market: Market = {
    base: [...start.base],
    trend: [...start.trend],
    teams: Object.fromEntries(Object.entries(start.teams).map(([name, t]) => [name, unpack(t)])),
  };
  const seen = new Set<string>();
  const rows = season
    .filter((m) => m.league === division && m.date > seed.until && m.date < before && m.goals)
    .sort((a, b) => (a.date + a.home < b.date + b.home ? -1 : 1));
  for (const m of rows) {
    const id = [m.date, m.home, m.away].join('|');
    if (seen.has(id)) continue;
    seen.add(id);
    const home = (market.teams[m.home] ??= fresh()),
      away = (market.teams[m.away] ??= fresh());
    const early = marketGoals(m, false),
      late = marketGoals(m, true);
    if (!late.every(Number.isFinite)) continue;
    const kh = home.n > 10 ? 0.06 : 0.15,
      ka = away.n > 10 ? 0.06 : 0.15;
    const e1 = late[0] - (market.base[0] + home.att - away.dfn),
      e2 = late[1] - (market.base[1] + away.att - home.dfn);
    home.att += kh * e1;
    away.dfn -= ka * e1;
    away.att += ka * e2;
    home.dfn -= kh * e2;
    market.base = [market.base[0] + 0.01 * e1, market.base[1] + 0.01 * e2];
    home.n++;
    away.n++;
    const x = m.goals![0] - Math.exp(late[0]),
      y = m.goals![1] - Math.exp(late[1]);
    home.luck = mix(home.luck, x, y);
    away.luck = mix(away.luck, y, x);
    if (!early.every(Number.isFinite)) continue;
    const move = [late[0] - early[0], late[1] - early[1]];
    const closed = m.prices.AvgCH !== undefined;
    for (const [t, u, v] of [
      [home, move[0], move[1]],
      [away, move[1], move[0]],
    ] as const) {
      t.drift = mix(t.drift, u, v);
      t.last = [u, v];
      if (closed) {
        t.s = t.s.map((n, i) => n * decays[i >> 1] + (i % 2 ? v : u));
        t.w = t.w.map((n, i) => n * decays[i] + 1);
      }
    }
    if (closed) {
      home.home = home.home.map((n, i) => n * 0.85 + [move[0], move[1], 1][i]);
      away.away = away.away.map((n, i) => n * 0.85 + [move[1], move[0], 1][i]);
      const add = [
        move[0] - move[1],
        Math.exp(late[0]) + Math.exp(late[1]) - Math.exp(early[0]) - Math.exp(early[1]),
        Math.abs(move[0] - move[1]),
        1,
      ];
      market.trend = market.trend.map((n, i) => n * 0.98 + add[i]);
    }
  }
  return market;
}

/** Same order as `vector` in scripts/friday/train2.py. */
export function marketFeatures(market: Market, m: Match) {
  const home = market.teams[m.home] ?? fresh(),
    away = market.teams[m.away] ?? fresh();
  const p = marketGoals(m, false);
  const h = market.base[0] + home.att - away.dfn,
    a = market.base[1] + away.att - home.dfn;
  const mean = (v: number[]) => {
    const w = v[v.length - 1];
    return v.slice(0, -1).map((n) => (w ? n / w : NaN));
  };
  const spread = (t: Team) => t.s.map((n, i) => (t.w[i >> 1] > 0 ? n / t.w[i >> 1] : NaN));
  return [
    h,
    a,
    Math.exp(h) + Math.exp(a),
    Math.exp(h) - Math.exp(a),
    p[0] - h,
    p[1] - a,
    ...p,
    Math.min(home.n, 40),
    Math.min(away.n, 40),
    ...home.drift,
    ...away.drift,
    ...home.last,
    ...away.last,
    ...home.luck,
    ...away.luck,
    ...spread(home),
    ...spread(away),
    ...mean(home.home),
    ...mean(away.away),
    ...mean(market.trend),
  ];
}

const forests = Object.fromEntries(
  sides.map((side) => [
    side,
    model.closing[side].split('|').map((t) => t.split(';').map((n) => n.split(',').map(Number))),
  ]),
) as Record<Side, number[][][]>;

/** Early market chance and predicted closing chance per outcome. */
export function closing2(form: League, market: Market, m: Match): Prediction {
  const p = m.prices;
  const inv = (c: string) => 1 / (p[c] ?? NaN);
  const one = fair([p.AvgH, p.AvgD, p.AvgA]),
    two = fair([p['Avg>2.5'], p['Avg<2.5']]);
  const out: Prediction = {};
  if (![...one, ...two].every(Number.isFinite)) return out;
  const early: Record<Side, number> = {
    H: one[0],
    D: one[1],
    A: one[2],
    '>2.5': two[0],
    '<2.5': two[1],
  };
  const shared = [
    early.H,
    early.D,
    early['>2.5'],
    (new Date(m.date).getUTCDay() + 6) % 7,
    ...leagues.map((l) => Number(l === m.league)),
    ...features(form, m),
    ...marketFeatures(market, m),
  ];
  for (const side of sides) {
    const group = side.includes('2.5') ? ['>2.5', '<2.5'] : ['H', 'D', 'A'];
    const x = [
      logit(early[side]),
      group.reduce((s, o) => s + inv('Avg' + o), 0),
      ...['B365', 'BW', 'Max', 'BFE'].flatMap((b) =>
        group.map((o) => Math.log((p[b + o] ?? NaN) / p['Avg' + o])),
      ),
      ...shared,
    ];
    out[side] = {
      market: early[side],
      p: sigmoid(logit(early[side]) + forests[side].reduce((s, nodes) => s + tree(nodes, x), 0)),
    };
  }
  return out;
}
