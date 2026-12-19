import { expect, it } from 'vitest';
import { history } from '../server/champions-history';
import { championTeam } from '../src/domain/champions-teams';

it('covers four complete CL seasons without qualifiers, duplicates or invalid dates', () => {
  expect(history).toHaveLength(628);
  const appearances = new Set<string>();
  for (const [year, count, goals] of [
    [2022, 125, 372],
    [2023, 125, 375],
    [2024, 189, 616],
    [2025, 189, 651],
  ]) {
    const season = history.filter((m) => m.date >= year + '-09-01' && m.date < year + 1 + '-07-01');
    expect(season).toHaveLength(count);
    expect(season.reduce((sum, m) => sum + m.score[0] + m.score[1], 0)).toBe(goals);
    for (const m of season) {
      expect(new Date(m.date).toISOString().slice(0, 10)).toBe(m.date);
      for (const club of [m.home, m.away]) appearances.add(m.date + club);
    }
  }
  expect(appearances.size).toBe(1256);
});
it('maps only verified IDs, keeping unmapped opponents as names', () => {
  const ids = new Map<string, string | null>();
  for (const m of history)
    for (const side of ['home', 'away'] as const) {
      const name = m[side],
        id = side === 'home' ? m.homeId : m.awayId;
      if (ids.has(name)) expect(id).toBe(ids.get(name));
      ids.set(name, id);
    }
  expect(ids.size).toBe(66);
  const verified = new Set([...ids.values()].filter((id) => id !== null));
  expect(verified.size).toBe(28);
  for (const id of verified) expect(championTeam(id, 'unknown').name).not.toBe('unknown');
  expect(ids.get('Club Brugge KV')).toBe('851');
  expect(ids.get('Royale Union Saint-Gilloise')).toBeNull();
  expect(history.filter((m) => m.homeId || m.awayId)).toHaveLength(515);
});
it('keeps only 90-minute scores for games decided in overtime or shootouts', () => {
  for (const [date, id, score] of [
    ['2024-03-12', '57', [1, 0]],
    ['2024-03-13', '78', [2, 1]],
    ['2024-04-17', '65', [1, 1]],
    ['2025-02-19', '674', [2, 1]],
    ['2025-03-11', '64', [0, 1]],
    ['2025-03-12', '78', [1, 0]],
    ['2025-05-06', '108', [3, 3]],
    ['2026-02-25', 'Juventus FC', [3, 0]],
    ['2026-03-17', '498', [3, 0]],
    ['2026-05-30', '524', [1, 1]],
  ] as const) {
    expect(history.find((m) => m.date === date && (m.homeId ?? m.home) === id)?.score).toEqual(
      score,
    );
  }
});
