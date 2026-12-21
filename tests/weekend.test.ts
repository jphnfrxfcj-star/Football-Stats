import { expect, it } from 'vitest';
import { choose, settle, windowAt, token, valid, snapshot } from '../server/weekend/run';
import { baseFixture } from '../server/providers/free-football';
import { historyBefore, predict } from '../server/weekend/model';

const day = '2026-12-25';
const now = Date.parse(day + 'T11:00Z');
const fixture = baseFixture(
  2026,
  'Arsenal',
  'Chelsea',
  day,
  '16:00',
  { name: 'csv', url: '', fetchedAt: day },
  'E0',
);
const leg = (id: string, division: string) => ({
  id,
  division,
  home: id + '-h',
  away: id + '-a',
  market: 'over15' as const,
  p: 0.75,
  odd: 1.5,
  kickoff: fixture.kickoff,
  observedAt: new Date(now).toISOString(),
});

it('uses Brussels noon in summer and winter with distinct dated credentials', () => {
  expect(windowAt(now)).toEqual({ friday: day, mode: 'register' });
  expect(windowAt(now + 900000)).toBeNull();
  expect(windowAt(Date.parse('2026-08-21T10:00Z'))?.mode).toBe('register');
  expect(windowAt(Date.parse('2026-08-21T11:00Z'))).toBeNull();
  expect(windowAt(now + 4 * 86400000)).toEqual({ friday: day, mode: 'settle' });
  expect(valid('Bearer ' + token('key', day, 'register'), token('key', day, 'settle'))).toBe(false);
});
it('keeps W17 cross-league and disjoint, W10 can use the same league', () => {
  const inputs = [leg('1', 'E0'), leg('2', 'E0'), leg('3', 'D1'), leg('4', 'I1')];
  expect(choose(inputs.slice(0, 2), true)).toHaveLength(0);
  expect(choose(inputs.slice(0, 2), false)).toHaveLength(1);
  const tickets = choose(inputs, true);
  expect(new Set(tickets.flatMap((t) => t.legs.map((l) => l.id))).size).toBe(4);
  expect(settle(tickets, [])[0].net).toBeNull();
  const results = inputs.map((l) => ({
    ...fixture,
    id: l.id,
    home: { ...fixture.home, id: l.home },
    away: { ...fixture.away, id: l.away },
    status: 'finished' as const,
    homeGoals: 1,
    awayGoals: 1,
  }));
  expect(settle(tickets, results)[0].net).toBe(1.25);
  results[0].homeGoals = 0;
  expect(settle(tickets, results)[0].net).toBe(-1);
});
it('excludes Friday results, short history, duplicate quotes and stale prices', () => {
  const history = Array.from({ length: 20 }, (_, i) => ({
    ...fixture,
    id: String(i),
    sourceDate: new Date(now - (19 - i) * 86400000).toISOString().slice(0, 10),
    status: 'finished' as const,
    homeGoals: 1,
    awayGoals: 1,
  }));
  expect(predict('E0', historyBefore(history, day), fixture)).toBeNull();
  const past = historyBefore(history, '2026-12-26');
  const quote = {
    home: 'Arsenal',
    away: 'Chelsea',
    market: 'over15',
    bookmaker: 'Unibet België',
    kickoff: fixture.kickoff,
    date: day,
    decimal: 1.5,
    updatedAt: null,
    observedAt: new Date(now).toISOString(),
  };
  const run = (quotes: (typeof quote)[]) =>
    snapshot(
      day,
      [fixture],
      new Map([['E0', past]]),
      { kind: 'feed', source: 'test', fetchedAt: day, message: '', quotes },
      now,
    );
  expect(run([quote]).legs).toHaveLength(1);
  expect(run([quote, quote]).legs).toHaveLength(0);
  expect(run([{ ...quote, observedAt: new Date(now - 300001).toISOString() }]).legs).toHaveLength(
    0,
  );
});
