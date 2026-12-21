import type { Fixture } from '../../src/domain/models';
import artifact from './model.json';

export const markets = ['over15', 'btts', 'over25'] as const;
export type Market = (typeof markets)[number];
export const divisions = ['D1', 'E0', 'F1', 'I1', 'SP1'] as const;
export const version = 'weekend-w17-w10-v1';
const ordinal = (date: string) => Date.parse(date.slice(0, 10)) / 86400000;
const day = (f: Fixture) => f.sourceDate ?? f.kickoff.slice(0, 10);
type Result = {
  date: number;
  scored: number;
  conceded: number;
  shots: number | null;
  against: number | null;
  weakAttack: boolean;
  weakDefence: boolean;
};
const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);

export function historyBefore(fixtures: Fixture[], friday: string) {
  const past = new Map<string, Result[]>();
  const seen = new Set<string>();
  const recent = (id: string) => past.get(id)?.slice(-10) ?? [];
  const pending: [string, Result][] = [];
  function flush() {
    for (const [id, row] of pending) {
      const rows = past.get(id) ?? [];
      rows.push(row);
      past.set(id, rows);
    }
    pending.length = 0;
  }
  let previous = '';
  for (const f of fixtures
    .filter((f) => day(f) < friday && f.status === 'finished')
    .sort((a, b) => day(a).localeCompare(day(b)))) {
    if (f.homeGoals === null || f.awayGoals === null || seen.has(f.id))
      throw Error('Invalid weekend history');
    seen.add(f.id);
    const date = day(f);
    const offset = (new Date(date).getUTCDay() + 2) % 7;
    const batch = date >= '2023-07-01' && offset <= 3 ? String(ordinal(date) - offset) : date;
    if (batch !== previous) flush();
    previous = batch;
    for (const side of ['home', 'away'] as const) {
      const other = side === 'home' ? 'away' : 'home';
      const opp = recent(f[other].id);
      pending.push([
        f[side].id,
        {
          date: ordinal(date),
          scored: side === 'home' ? f.homeGoals : f.awayGoals,
          conceded: side === 'home' ? f.awayGoals : f.homeGoals,
          shots: f.statistics?.[side].shotsOnTarget ?? null,
          against: f.statistics?.[other].shotsOnTarget ?? null,
          weakAttack: opp.length === 10 && sum(opp.map((r) => r.scored)) <= 12,
          weakDefence: opp.length === 10 && sum(opp.map((r) => r.conceded)) >= 15,
        },
      ]);
    }
  }
  flush();
  return past;
}

export function predict(division: string, history: Map<string, Result[]>, target: Fixture) {
  const x: number[] = artifact.leagues.map((l) => Number(l === division));
  const extra: number[] = [];
  let weak = true;
  for (const team of [target.home, target.away]) {
    const rows = history.get(team.id)?.slice(-20);
    if (!rows || rows.length < 20) return null;
    const last = rows.slice(-10);
    const rest = ordinal(day(target)) - rows[19].date;
    x.push(Math.min(14, rest), Number(rest <= 4));
    for (const field of ['scored', 'conceded'] as const) {
      const avg = sum(rows.map((r) => r[field])) / 20;
      const shots = last
        .map((r) => r[field === 'scored' ? 'shots' : 'against'])
        .filter((v) => v !== null);
      x.push(
        sum(last.slice(-5).map((r) => r[field])) / 5,
        avg,
        shots.length ? sum(shots) / shots.length : 4,
        Number(shots.length < 10),
      );
      const vs = rows.filter((r) => (field === 'scored' ? r.weakDefence : r.weakAttack));
      extra.push((sum(vs.map((r) => r[field])) + 5 * avg) / (5 + vs.length));
    }
    const overs = Math.max(1, last.filter((r) => r.scored + r.conceded >= 2).length);
    extra.push(
      last.filter((r) => !r.scored).length / 10,
      last.filter((r) => !r.scored && r.conceded >= 2).length / overs,
      last.filter((r) => r.conceded >= 2).length / overs,
    );
    weak = weak && sum(last.map((r) => r.scored)) <= 12 && sum(last.map((r) => r.conceded)) >= 15;
  }
  x.push(...extra, Number(weak), Math.min(extra[3], extra[8]));
  const score = (m: typeof artifact.models.O15) => {
    const z = x.reduce(
      (s, v, i) => s + ((v - m.mean[i]) / m.scale[i]) * m.weights[i + 1],
      m.weights[0],
    );
    const p = 1 / (1 + Math.exp(-(m.calibration[0] + m.calibration[1] * z)));
    if (!Number.isFinite(p)) throw Error('Invalid weekend probability');
    return p;
  };
  return {
    over15: score(artifact.models.O15),
    btts: score(artifact.models.BTTS),
    over25: score(artifact.models.O25),
  };
}
