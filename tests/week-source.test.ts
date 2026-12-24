import { afterEach, expect, it, vi } from 'vitest';
import { MultiLeagueProvider } from '../server/providers/multi-league';
import { divisions, espnCalendars } from '../src/domain/competitions';

afterEach(() => {
  vi.useRealTimers();
});

it('collects selected days in one pass per league without repairing unrequested results', async () => {
  vi.useFakeTimers({ now: new Date('2026-12-14T12:00:00Z') });
  const read = vi.fn(async (url: string) => ({
    fetchedAt: '2026-12-14T11:00:00Z',
    text: url.includes('githubusercontent')
      ? JSON.stringify({
          matches: url.endsWith('/en.1.json')
            ? [
                { date: '2026-12-13', time: '15:00', team1: 'Liverpool FC', team2: 'Everton FC' },
                { date: '2026-12-19', time: '15:00', team1: 'Arsenal FC', team2: 'Chelsea FC' },
              ]
            : url.endsWith('/es.1.json')
              ? [
                  {
                    date: '2026-12-16',
                    time: '19:30',
                    team1: 'Deportivo Alavés',
                    team2: 'Getafe CF',
                  },
                ]
              : [],
        })
      : 'Div,Date,Time,HomeTeam,AwayTeam,FTHG,FTAG\n',
  }));
  const provider = new MultiLeagueProvider(2026, read);
  expect(await provider.fixtures([])).toEqual([]);
  expect(read).not.toHaveBeenCalled();
  const dates = ['2026-12-19', '2026-12-16', '2026-12-19'] as const;
  const rows = await provider.fixtures(dates);
  expect(rows.map((f) => f.sourceDate)).toEqual(['2026-12-16', '2026-12-19']);
  expect(read.mock.calls.filter(([url]) => url.includes('githubusercontent'))).toHaveLength(
    divisions.length - espnCalendars.length,
  );
  // ESPN is only read for the Belgian and Portuguese schedule of the requested days, never for result repair.
  const espn = read.mock.calls.map(([url]) => url).filter((url) => url.includes('espn.com'));
  expect(espn.every((url) => /\/(bel|por)\.1\//.test(url))).toBe(true);
  expect([...new Set(espn.map((url) => url.match(/dates=(\d+)/)![1]))].sort()).toEqual([
    '20261216',
    '20261219',
  ]);
  expect(await provider.fixtures('2026-12-19')).toEqual([rows[1]]);
});
