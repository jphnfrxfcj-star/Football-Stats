import { parse } from 'csv-parse/sync';
import model from './model.json';
import seed from './state.json';

export const version = model.version;
export const leagues = model.leagues;
export const sides = ['H', 'D', 'A', '>2.5', '<2.5'] as const;
export type Side = (typeof sides)[number];
/** Early market chance and predicted closing chance per outcome. */
export type Prediction = Partial<Record<Side, { market: number; p: number }>>;
type Num = number | null;
export type Match = {
  league: string;
  date: string;
  /** Kickoff in UK time, only in fixtures.csv and recent season files. */
  time?: string;
  home: string;
  away: string;
  goals: [number, number] | null;
  /** Shots, shots on target and corners, home then away. */
  stats: Num[];
  /** Football-Data price columns, such as AvgH or AvgC>2.5. */
  prices: Record<string, number>;
};
type Team = {
  v: number[][];
  w: number[];
  last: string | null;
  k: number;
  att: number;
  dfn: number;
  rows: Num[][];
};
export type League = { sums: number[]; over15: number[]; teams: Record<string, Team> };

const halfLives = [4, 12, 40];
const priceColumn = /^(Avg|AvgC|B365|BW|Max|BFE)(H|D|A|>2\.5|<2\.5)$/;
const num = (value: string | undefined) => {
  const n = value?.trim() ? Number(value) : NaN;
  return Number.isFinite(n) ? n : null;
};

/** Season files and fixtures.csv share the same columns; unknown rows are skipped. */
export function parseMatches(text: string): Match[] {
  const rows: Record<string, string>[] = parse(text, {
    columns: true,
    bom: true,
    skip_empty_lines: true,
    trim: true,
    relax_column_count: true,
  });
  return rows.flatMap((r) => {
    const d = r.Date?.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
    if (!d || !r.HomeTeam || !r.AwayTeam || !leagues.includes(r.Div)) return [];
    const home = num(r.FTHG),
      away = num(r.FTAG);
    return [
      {
        league: r.Div,
        date: `${d[3]}-${d[2]}-${d[1]}`,
        time: r.Time?.match(/^\d{2}:\d{2}$/)?.[0],
        home: r.HomeTeam,
        away: r.AwayTeam,
        goals: home === null || away === null ? null : ([home, away] as [number, number]),
        stats: ['HS', 'AS', 'HST', 'AST', 'HC', 'AC'].map((c) => num(r[c])),
        prices: Object.fromEntries(
          Object.entries(r).flatMap(([c, v]) => {
            const price = priceColumn.test(c) ? num(v) : null;
            return price !== null && price > 1 ? [[c, price]] : [];
          }),
        ),
      },
    ];
  });
}

const fresh = (): Team => ({
  v: halfLives.map(() => Array(13).fill(0)),
  w: [0, 0, 0],
  last: null,
  k: 0,
  att: 0,
  dfn: 0,
  rows: [],
});
const team = (league: League, name: string) => league.teams[name] ?? fresh();
function rates(league: League) {
  const [h, a, o, n] = league.sums;
  return n > 30 ? [h / n, a / n, o / n] : [1.45, 1.15, 0.75];
}
function expected(league: League, home: Team, away: Team) {
  const base = rates(league);
  return [
    Math.exp(Math.log(base[0]) + home.att - away.dfn),
    Math.exp(Math.log(base[1]) + away.att - home.dfn),
  ];
}

/** State before `before`: the stored seasons plus this season's finished matches. */
export function replay(division: string, season: Match[], before: string): League {
  const start = (seed.leagues as unknown as Record<string, League>)[division];
  const league = structuredClone(start);
  const seen = new Set<string>();
  const rows = season
    .filter((m) => m.league === division && m.date > seed.until && m.date < before && m.goals)
    .sort((a, b) => (a.date + a.home < b.date + b.home ? -1 : 1));
  for (const m of rows) {
    const id = [m.date, m.home, m.away].join('|');
    if (seen.has(id)) continue;
    seen.add(id);
    const home = (league.teams[m.home] ??= fresh()),
      away = (league.teams[m.away] ??= fresh());
    const [x, y] = m.goals!;
    const [eh, ea] = expected(league, home, away);
    home.att += 0.035 * (x - eh);
    away.dfn -= 0.035 * (x - eh);
    away.att += 0.035 * (y - ea);
    home.dfn -= 0.035 * (y - ea);
    const [hs, as, ht, at, hc, ac] = m.stats;
    for (const [t, gf, ga, own] of [
      [home, x, y, [hs, as, ht, at, hc, ac]],
      [away, y, x, [as, hs, at, ht, ac, hc]],
    ] as const) {
      const over = Number(gf + ga >= 2);
      const row = [
        gf,
        ga,
        ...own,
        over,
        Number(gf + ga >= 3),
        Number(gf > 0 && ga > 0),
        Number(ga === 0),
        Number(gf === 0),
      ];
      halfLives.forEach((half, i) => {
        const decay = 0.5 ** (1 / half);
        const old = t.v[i].map((v) => (t.w[i] > 0 ? v / t.w[i] : 0));
        t.v[i] = t.v[i].map((v, j) => v * decay + (row[j] ?? old[j]));
        t.w[i] = t.w[i] * decay + 1;
      });
      t.last = m.date;
      t.k++;
      t.rows = [...t.rows, [gf, ga, ...own.slice(0, 4), over]].slice(-20);
    }
    league.sums = league.sums.map((s, i) => s * 0.998 + [x, y, Number(x + y >= 2), 1][i]);
    league.over15 = [...league.over15, Number(x + y >= 2)].slice(-400);
  }
  return league;
}

/** Same order as scripts/friday/features.py, without the separate home/away series. */
export function features(league: League, m: Pick<Match, 'home' | 'away' | 'date'>) {
  const home = team(league, m.home),
    away = team(league, m.away);
  const [eh, ea] = expected(league, home, away);
  const t = eh + ea;
  const rest = (x: Team) =>
    x.last ? Math.min((Date.parse(m.date) - Date.parse(x.last)) / 86400000, 30) : 30;
  return [
    ...[home, away].flatMap((x) =>
      x.v.flatMap((row, i) => row.map((v) => (x.w[i] > 0 ? v / x.w[i] : NaN))),
    ),
    eh,
    ea,
    t,
    Math.abs(eh - ea),
    1 - Math.exp(-t) * (1 + t),
    ...rates(league),
    Math.min(home.k, 99),
    Math.min(away.k, 99),
    rest(home),
    rest(away),
    Number(m.date.slice(5, 7)),
  ];
}

export const logit = (p: number) => Math.log(p / (1 - p));
export const sigmoid = (z: number) => 1 / (1 + Math.exp(-z));

/** Over 1.5 from both teams' last 20 matches; null without 20 matches each. */
export function last20(league: League, m: Pick<Match, 'home' | 'away'>): number | null {
  const mean = (rows: Num[][], j: number) => {
    const v = rows.map((r) => r[j]).filter((n) => n !== null);
    return v.length ? v.reduce((a, b) => a + b, 0) / v.length : NaN;
  };
  const sets = [team(league, m.home).rows, team(league, m.away).rows];
  if (sets.some((rows) => rows.length < 20) || league.over15.length < 60) return null;
  const x = sets.flatMap((rows) => Array.from({ length: 7 }, (_, j) => mean(rows, j)));
  x.push(logit(league.over15.reduce((a, b) => a + b, 0) / league.over15.length));
  const { mean: mu, scale, weights } = model.last20;
  const p = sigmoid(
    x.reduce((s, v, i) => s + ((v - mu[i]) / scale[i]) * weights[i + 1], weights[0]),
  );
  return Number.isFinite(p) ? p : null;
}

type Node = number[];
export function tree(nodes: Node[], x: number[]) {
  let node = nodes[0];
  while (node.length > 1) {
    const [feature, threshold, left, right, missing, defaultLeft] = node;
    let v = x[feature];
    let goLeft: boolean;
    if (Number.isNaN(v) && missing === 2) goLeft = defaultLeft === 1;
    else {
      if (Number.isNaN(v)) v = 0;
      goLeft = v <= threshold;
    }
    node = nodes[goLeft ? left : right];
  }
  return node[0];
}

/** Predicted closing probability per outcome, from early market prices and form. */
export function closing(league: League, m: Match): Prediction {
  const p = m.prices;
  const inv = (c: string) => 1 / (p[c] ?? NaN);
  const one = inv('AvgH') + inv('AvgD') + inv('AvgA');
  const two = inv('Avg>2.5') + inv('Avg<2.5');
  const form = features(league, m);
  const trees = model.closing as unknown as Record<Side, Node[][]>;
  const out: Prediction = {};
  if (![one, two].every(Number.isFinite)) return out;
  for (const side of sides) {
    const goals = side.includes('2.5');
    const group = goals ? ['>2.5', '<2.5'] : ['H', 'D', 'A'];
    const total = goals ? two : one;
    const market = inv('Avg' + side) / total;
    const x = [
      logit(market),
      total,
      ...['B365', 'BW', 'Max', 'BFE'].flatMap((b) =>
        // BW has no goals prices in the source; training used an empty column there.
        group.map((o) => Math.log((p[b + o] ?? NaN) / p['Avg' + o])),
      ),
      inv('AvgH') / one,
      inv('AvgD') / one,
      inv('Avg>2.5') / two,
      (new Date(m.date).getUTCDay() + 6) % 7,
      ...leagues.map((l) => Number(l === m.league)),
      ...form,
    ];
    out[side] = {
      market,
      p: sigmoid(logit(market) + trees[side].reduce((s, nodes) => s + tree(nodes, x), 0)),
    };
  }
  return out;
}
