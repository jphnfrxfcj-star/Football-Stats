import { describe, expect, it } from 'vitest';
import { leagueElo, type Match } from '../../src/analysis/v2/elo';
import { leagueForm, teamForm } from '../../src/analysis/v2/form';

const row = (date: string, residual: number, home = true, scored = 1, conceded = 0) => ({
  date,
  home,
  scored,
  conceded,
  residual,
});

function match(
  id: string,
  date: string,
  home: string,
  away: string,
  homeGoals: number | null,
  awayGoals: number | null,
  season = '2025',
): Match {
  return {
    id,
    date,
    season,
    home: { id: home },
    away: { id: away },
    status: homeGoals === null ? 'scheduled' : 'finished',
    homeGoals,
    awayGoals,
  };
}

function byDay(matches: Match[]) {
  const days = new Map<string, Match[]>();
  for (const m of matches) days.set(m.date, [...(days.get(m.date) ?? []), m]);
  return [...days.keys()].sort().map((d) => days.get(d)!);
}

describe('F1 · teamForm', () => {
  it('rewards a win at E=0.3 more than a win at E=0.8', () => {
    const weak = teamForm([row('2025-08-01', 1 - 0.3)], '2025-08-02', true, null);
    const strong = teamForm([row('2025-08-01', 1 - 0.8)], '2025-08-02', true, null);
    expect(weak.form).toBeCloseTo(0.7, 12);
    expect(strong.form).toBeCloseTo(0.2, 12);
  });

  it('halves the weight of a 60-day-old match, while the control is unweighted', () => {
    const form = teamForm(
      [row('2025-06-02', 1), row('2025-08-01', 0)],
      '2025-08-01T00:00:01Z',
      true,
      null,
    );
    // weights ≈ 0.5 and ≈ 1 → (0.5 × 1) / 1.5
    expect(form.form).toBeCloseTo(1 / 3, 4);
    expect(form.flat).toBe(0.5);
  });

  it('uses only earlier matches and at most twenty', () => {
    const history = Array.from({ length: 25 }, (_, i) =>
      row(`2025-07-${String(i + 1).padStart(2, '0')}`, i < 5 ? 1 : 0),
    );
    const form = teamForm([...history, row('2025-08-01', 1)], '2025-08-01', true, null);
    expect(form.n).toBe(20);
    expect(form.flat).toBe(0);
  });

  it('returns no estimate for an empty series', () => {
    expect(teamForm([], '2025-08-01', true, { scored: 1.5, conceded: 1.2 })).toEqual({
      n: 0,
      venueN: 0,
      form: null,
      flat: null,
      attack: 1.5,
      conceded: 1.2,
    });
  });

  it('shrinks attack and defence by role towards the prior with weight five', () => {
    const form = teamForm(
      [row('2025-07-01', 0, true, 3, 1), row('2025-07-08', 0, false, 0, 4)],
      '2025-08-01',
      true,
      { scored: 1.5, conceded: 1 },
    );
    expect(form.venueN).toBe(1);
    expect(form.attack).toBeCloseTo((3 + 5 * 1.5) / 6, 12);
    expect(form.conceded).toBeCloseTo((1 + 5 * 1) / 6, 12);
  });

  it('withholds attack and defence without a league prior', () => {
    const form = teamForm([row('2025-07-01', 0)], '2025-08-01', true, null);
    expect(form.attack).toBeNull();
    expect(form.conceded).toBeNull();
    expect(form.form).not.toBeNull();
  });
});

describe('F1 · leagueForm', () => {
  it('mirrors the home residual for the away side', () => {
    const matches = [
      match('a', '2025-08-01', 'A', 'B', 2, 0),
      match('b', '2025-08-08', 'A', 'B', null, null),
    ];
    const next = leagueForm(byDay(matches), leagueElo(matches)).get('b')!;
    expect(next.home.form).toBeCloseTo(0.5, 12);
    expect(next.away.form).toBeCloseTo(-0.5, 12);
  });

  it('flips the league prior for the away role and has none on the first day', () => {
    const matches = [
      match('a', '2025-08-01', 'A', 'B', 3, 1),
      match('b', '2025-08-08', 'C', 'D', null, null),
    ];
    const forms = leagueForm(byDay(matches), leagueElo(matches));
    expect(forms.get('a')!.home.attack).toBeNull();
    const next = forms.get('b')!;
    expect(next.home.attack).toBe(3);
    expect(next.home.conceded).toBe(1);
    expect(next.away.attack).toBe(1);
    expect(next.away.conceded).toBe(3);
  });

  it('carries form over a season boundary', () => {
    const matches = [
      match('a', '2025-05-20', 'A', 'B', 1, 0, '2024'),
      match('b', '2025-08-15', 'A', 'B', null, null, '2025'),
    ];
    const next = leagueForm(byDay(matches), leagueElo(matches)).get('b')!;
    expect(next.home.n).toBe(1);
    expect(next.home.form).toBeCloseTo(0.5, 12);
  });

  it('does not let a same-day result leak into the form of that day', () => {
    const matches = [
      match('a', '2025-08-01', 'A', 'B', 4, 0),
      match('b', '2025-08-01', 'A', 'C', 4, 0),
    ];
    const forms = leagueForm(byDay(matches), leagueElo(matches));
    expect(forms.get('b')!.home.n).toBe(0);
  });

  it('requires a pre-match Elo snapshot for every finished match', () => {
    const matches = [match('a', '2025-08-01', 'A', 'B', 1, 0)];
    expect(() => leagueForm(byDay(matches), new Map())).toThrow('Missing pre-match Elo for a');
  });
});
