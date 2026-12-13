import { expect, it } from 'vitest';
import { teamLoad, loadDifference, type LoadEvent } from '../../src/analysis/v2/load';

const target = '2026-10-11T14:00:00Z';
const previous: LoadEvent = {
  id: 'cup',
  kickoffUtc: '2026-10-08T20:00:00Z',
  endUtc: '2026-10-08T22:30:00Z',
  away: true,
  european: true,
  extraTime: true,
  status: 'finished',
};
const weekly: LoadEvent = {
  ...previous,
  id: 'league',
  kickoffUtc: '2026-10-04T14:00:00Z',
  endUtc: null,
  european: false,
  extraTime: false,
};
it('separates rest from kickoff gaps and includes the seven-day boundary', () => {
  const home = teamLoad([previous, weekly], target, target, 'complete');
  const away = teamLoad([weekly], target, target, 'complete');
  expect(home).toMatchObject({
    kickoffGapHours: 66,
    restHours: 63.5,
    games7: 2,
    consecutiveAway28: 2,
    lastExtraTime: 1,
    europeanAway96: 1,
  });
  expect(away).toMatchObject({ kickoffGapHours: 168, games7: 1, restHours: null });
  expect(loadDifference(home, away)).toMatchObject({
    kickoffGapHours: -102,
    restHours: null,
    europeanAway96: 1,
  });
});
it('recomputes windows after a kickoff change', () => {
  const later = '2026-10-13T14:00:00Z';
  expect(teamLoad([weekly, previous], later, later, 'complete')).toMatchObject({
    kickoffGapHours: 114,
    games7: 1,
    games14: 2,
    europeanAway96: 0,
  });
});
it('keeps missing coverage and times unknown', () => {
  for (const result of [
    teamLoad([previous], target, target, 'unknown'),
    teamLoad([{ ...previous, kickoffUtc: null }], target, target, 'complete'),
  ]) {
    expect(result).toMatchObject({ kickoffGapHours: null, games28: null, europeanAway96: null });
  }
});
it('separates pending matches and requires a known schedule for future Europe', () => {
  const asOf = '2026-10-07T14:00:00Z';
  const pending: LoadEvent = { ...previous, status: 'scheduled', endUtc: null, extraTime: null };
  const games = [weekly, pending, { ...pending, id: 'next', kickoffUtc: '2026-10-15T14:00:00Z' }];
  expect(teamLoad(games, asOf, target, 'complete')).toMatchObject({
    kickoffGapHours: null,
    games7: 1,
    upcomingEurope96: null,
  });
  expect(teamLoad(games, asOf, target, 'complete', true).upcomingEurope96).toBe(1);
});
