import { existsSync } from 'node:fs';
import { expect, it } from 'vitest';
import { clubNames, feeds } from '../server/friday/clubs';
import { weekendLogo } from '../src/domain/weekend-logos';

it('has its own local crest for every club in the weekend test', () => {
  const files = Object.keys(feeds).flatMap((league) =>
    clubNames(league).map((name) => {
      const file = weekendLogo(league, name);
      expect(file && existsSync('public' + file), `${league} ${name}`).toBe(true);
      return file;
    }),
  );
  expect(new Set(files).size).toBe(files.length);
});

it('finds the crest by the Unibet name within the competition only', () => {
  expect(weekendLogo('P1', 'Sporting Lisbon')).toBe(weekendLogo('P1', 'Sp Lisbon'));
  expect(weekendLogo('E0', 'Manchester United')).toBe('/clubs/33.v1.png');
  expect(weekendLogo('N1', 'Barcelona')).toBeNull();
  expect(weekendLogo('N1', 'Onbekend')).toBeNull();
});
