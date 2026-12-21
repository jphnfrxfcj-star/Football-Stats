import type { Fixture } from '../../src/domain/models';
import { earlierFixtures } from './predict';
import model from './quality-v1.json';

export const QUALITY_VERSION = 'over15-shots-opponents-v1';
const date = (f: Fixture) => f.sourceDate ?? f.kickoff.slice(0, 10);
const involves = (f: Fixture, id: string) => f.home.id === id || f.away.id === id;
function score(f: Fixture, id: string) {
  return f.home.id === id ? [f.homeGoals!, f.awayGoals!] : [f.awayGoals!, f.homeGoals!];
}

// Earlier is newest first. Classify each opponent as of that meeting's preceding day.
function form(earlier: Fixture[], id: string) {
  const last = earlier.filter((f) => involves(f, id)).slice(0, 20);
  if (last.length < 20) throw Error('Insufficient Pro history');
  const recent = last.slice(0, 10);
  const shots = [0, 0];
  let scored = 0,
    against = 0,
    overs = 0,
    solo = 0;
  let complete = true;
  for (const f of recent) {
    const [gf, ga] = score(f, id);
    scored += gf;
    against += ga;
    if (gf + ga >= 2) overs++;
    if (gf === 0 && ga >= 2) solo++;
    const home = f.home.id === id;
    const values = [
      f.statistics?.[home ? 'home' : 'away']?.shotsOnTarget,
      f.statistics?.[home ? 'away' : 'home']?.shotsOnTarget,
    ];
    values.forEach((v, i) => {
      if (typeof v !== 'number' || !Number.isInteger(v) || v < 0) complete = false;
      else shots[i] += v;
    });
  }
  const totals = [0, 0],
    selected = [0, 0],
    counts = [0, 0];
  for (const f of last) {
    const opponent = f.home.id === id ? f.away.id : f.home.id;
    let n = 0,
      gf = 0,
      ga = 0;
    for (const prev of earlier) {
      if (date(prev) >= date(f) || !involves(prev, opponent)) continue;
      const [x, y] = score(prev, opponent);
      gf += x;
      ga += y;
      if (++n === 10) break;
    }
    score(f, id).forEach((value, i) => {
      totals[i] += value;
      if (n === 10 && (i === 0 ? ga >= 15 : gf <= 12)) {
        selected[i] += value;
        counts[i]++;
      }
    });
  }
  const [attack, defence] = totals.map(
    (sum, i) => (selected[i] + (5 * sum) / 20) / (5 + counts[i]),
  );
  return {
    shots: shots.map((s) => s / 10),
    complete,
    attack,
    defence,
    weak: scored <= 12 && against >= 15,
    high: overs >= 8,
    dependent: overs >= 8 && 2 * solo >= overs,
  };
}

export function qualityRegistration(history: Fixture[], target: Fixture, at: string, pro: unknown) {
  const base = { q_version: QUALITY_VERSION, q_probability: null, q_group: null };
  if (typeof pro !== 'number' || !(pro > 0 && pro < 1)) return { ...base, q_reason: 'missing-pro' };
  try {
    const earlier = earlierFixtures(history, target, Date.parse(at));
    const a = form(earlier, target.home.id),
      b = form(earlier, target.away.id);
    // Bit mask for overlapping groups: profile, both high, at least one dependent.
    const q_group =
      a.weak && b.weak ? 1 + (a.high && b.high ? 2 : 0) + (a.dependent || b.dependent ? 4 : 0) : 0;
    if (!a.complete || !b.complete) return { ...base, q_group, q_reason: 'missing-shots' };
    const inputs = [...a.shots, ...b.shots, a.attack, b.attack, a.defence, b.defence];
    const z = inputs.reduce(
      (v, x, i) => v + ((x - model.mean[i]) / model.scale[i]) * model.weights[i],
      Math.log(pro / (1 - pro)),
    );
    if (!Number.isFinite(z)) throw Error('Invalid inputs');
    return {
      ...base,
      q_group,
      q_probability: 1 / (1 + Math.exp(-z)),
      q_reason: null,
      q_inputs: JSON.stringify(inputs),
    };
  } catch {
    return { ...base, q_reason: 'calculation-error' };
  }
}
