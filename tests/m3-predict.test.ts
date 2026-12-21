import { describe, expect, it } from 'vitest';
import { predictM3 } from '../server/m3/predict';
import { competitionLeague } from '../src/domain/competitions';
import { asFixture, league } from './model-v2/fixtures/synthetic-league';

describe('Over 1.5 prospective comparison', () => {
  const games = league();
  const target = asFixture(games[170], true);
  const known = games.slice(0, 170).map((row) => asFixture(row));
  const when = '2023-10-19T15:15:00Z';

  it('freezes the replay estimates and provides a stable input fingerprint', () => {
    const result = predictM3(known, target, when);
    expect(result).toMatchObject({
      m3_version: 'over15-blend-v1',
      m3_registered_at: when,
      m3_reason: null,
      m3_history_count: 170,
      m3_history_until: '2023-10-19',
      m3_input_hash: expect.stringMatching(/^[a-f0-9]{64}$/),
    });
    expect(result.m3_league).toBeCloseTo(0.7906976744186046, 12);
    expect(result.m3_weighted).toBeCloseTo(0.7678736935700612, 12);
    expect(result.m3_adjusted).toBeCloseTo(0.831396352022626, 12);
    expect(result.m3_blend).toBeCloseTo(0.826979801567889, 12);
  });

  it('isolates the division and season window, target day and registration cutoff', () => {
    const row = known[0];
    const mixed = [
      ...known,
      ...games.slice(170).map((game) => asFixture(game)),
      { ...row, league: competitionLeague('SP1') },
      { ...row, id: 'free-fixture-2018-other', sourceDate: '2018-09-10' },
      { ...row, id: target.id },
      { ...row, sourceDate: target.sourceDate },
      { ...row, kickoff: when },
      { ...row, status: 'live' as const },
    ];
    expect(predictM3(mixed.reverse(), target, when)).toEqual(predictM3(known, target, when));
  });

  it('abstains for both estimates on missing, stale or inconsistent observations', () => {
    const stale = { status: 'stale' as const, source: 'test', updatedAt: null };
    const noPrediction = { m3_weighted: null, m3_blend: null };
    expect(predictM3(known.slice(0, 30), target, when)).toMatchObject({
      ...noPrediction,
      m3_reason: 'short-history',
    });
    expect(predictM3(known, { ...target, availability: stale }, when)).toMatchObject({
      ...noPrediction,
      m3_reason: 'degraded-source',
    });
    expect(predictM3([...known, known[0]], target, when)).toMatchObject({
      ...noPrediction,
      m3_reason: 'duplicate-history',
    });
    expect(
      predictM3([{ ...known[0], homeGoals: null }, ...known.slice(1)], target, when),
    ).toMatchObject({ ...noPrediction, m3_reason: 'missing-score' });
    expect(predictM3(known, target, target.kickoff)).toMatchObject({
      ...noPrediction,
      m3_reason: 'invalid-target',
    });
  });
});

import { registerM3 } from '../server/m3/register';
import { vi } from 'vitest';
import frozen from '../server/m3/quality-v1.json';
import research from '../docs/m3/quality-results.json';

it('matches the independent Python quality replay and isolates missing shots', () => {
  expect(research.models['shots attack defence']).toMatchObject(frozen);
  const games = league();
  const target = asFixture(games[170], true);
  const history = games.slice(0, 170).map((g) => asFixture(g));
  const clock = () => Date.parse('2023-10-19T15:15:00Z');
  const row = registerM3(history, target, clock);
  expect(row.q_probability).toBeCloseTo(0.8317692864329254, 12);
  expect(registerM3([...history, asFixture(games[171])].reverse(), target, clock)).toEqual(row);
  const missing = registerM3(
    history.map((f) => ({ ...f, statistics: null })),
    target,
    clock,
  );
  expect(missing).toMatchObject({
    q_probability: null,
    q_reason: 'missing-shots',
    m3_blend: row.m3_blend,
  });
  try {
    vi.stubEnv('M3_QUALITY_SHADOW', 'false');
    expect(registerM3(history, target, clock)).toEqual(
      predictM3(history, target, new Date(clock()).toISOString()),
    );
  } finally {
    vi.unstubAllEnvs();
  }
});

it('flags the profile and both overlapping subgroups before kickoff', () => {
  const games = league();
  const target = asFixture(games[170], true);
  const history = games.slice(0, 170).map((g) => {
    const f = asFixture(g);
    const home = [target.home.id, target.away.id].includes(f.home.id);
    return { ...f, homeGoals: home ? 0 : 2, awayGoals: home ? 2 : 0 };
  });
  expect(registerM3(history, target, () => Date.parse('2023-10-19T15:15:00Z')).q_group).toBe(7);
});
