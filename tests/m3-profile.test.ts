import { expect, it } from 'vitest';
import { classifyProfile, teamProfile } from '../src/analysis/over15-profile';

function profile(scores: string) {
  return teamProfile(
    scores.split(' ').map((score) => {
      const [scored, conceded] = score.split('-').map(Number);
      return { scored, conceded };
    }),
  );
}

// Last ten before 20 December 2026, newest first and own goals first.
it('distinguishes opponent-only overs from a scoreless draw for Getafe – Levante', () => {
  const getafe = profile('0-2 0-3 0-0 0-3 0-2 3-1 0-4 1-1 0-3 1-0');
  const levante = profile('3-3 1-2 1-3 1-1 0-0 0-2 1-2 3-1 1-1 3-3');
  expect(getafe).toEqual({
    games: 10,
    overs: 8,
    opponentOnly: 6,
    scoreless: 7,
    drought: 5,
    scored: 5,
    conceded: 19,
    twoPlus: 1,
  });
  expect(levante.twoPlus).toBe(3);
  expect(classifyProfile(getafe, levante)).toEqual({ dependent: true, weakPair: false });
  expect(classifyProfile(levante, getafe)).toEqual(classifyProfile(getafe, levante));
});

it('keeps Genoa – Udinese outside both groups despite frequent overs', () => {
  const genoa = profile('0-3 2-2 0-4 2-0 1-2 2-1 2-0 1-0 0-2 2-1');
  const udinese = profile('2-3 0-4 1-0 1-1 1-2 2-5 0-0 0-2 0-3 1-2');
  expect(genoa).toMatchObject({ overs: 9, opponentOnly: 3, twoPlus: 5, drought: 1 });
  expect(udinese).toMatchObject({ overs: 8, opponentOnly: 3, twoPlus: 2, drought: 0 });
  expect(classifyProfile(genoa, udinese)).toEqual({ dependent: false, weakPair: false });
});

it('respects inclusive boundaries and excludes insufficient histories', () => {
  const team = profile('0-2 0-2 0-2 0-2 2-2 2-2 2-2 1-1 1-0 1-0 9-9');
  expect(team).toMatchObject({ games: 10, overs: 8, opponentOnly: 4, conceded: 15 });
  expect(classifyProfile(team, team)).toEqual({ dependent: true, weakPair: true });
  const short = profile('0-2 0-2 0-2 0-2 0-2 0-2 0-2 0-2 0-2');
  expect(short.drought).toBe(9);
  expect(classifyProfile(team, short)).toEqual({ dependent: false, weakPair: false });
  expect(teamProfile([]).drought).toBe(0);
});
