import { expect, it } from 'vitest';
import { recentStats } from '../src/components/ChampionsAnalysis';
import type { HistoryMatch } from '../src/domain/champions';

const rows: HistoryMatch[] = [
  { date: '2026-11-18', home: 'A', away: 'B', homeId: '1', awayId: '2', score: [2, 1] },
  { date: '2026-11-12', home: 'C', away: 'A', homeId: null, awayId: '1', score: [0, 0] },
  { date: '2026-10-28', home: 'D', away: 'A', homeId: '4', awayId: '1', score: [3, 1] },
];

it('compares goals, clean sheets, form and markets from the selected club perspective', () => {
  expect(recentStats('1', rows)).toEqual({
    count: 3,
    scored: 3,
    against: 4,
    average: 1,
    clean: 1,
    both: 2,
    over: 2,
    form: ['W', 'G', 'V'],
  });
  expect(recentStats('1', rows, 'away')).toEqual({
    count: 2,
    scored: 1,
    against: 3,
    average: 0.5,
    clean: 1,
    both: 1,
    over: 1,
    form: ['G', 'V'],
  });
  expect(recentStats('1', rows, 'home').average).toBe(2);
});
it('keeps an absent venue sample separate from a real goalless result', () => {
  expect(recentStats('1', [rows[1]], 'home').average).toBeNull();
  expect(recentStats('1', [rows[1]], 'away').average).toBe(0);
});
