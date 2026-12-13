import type { EventRevision, Prediction, ResultRevision } from '../../../src/analysis/v2/types';

const first: EventRevision = {
  provider: 'cup',
  eventId: 'one',
  competitionId: 'C',
  season: '2026',
  homeId: 'north',
  awayId: 'south',
  kickoffUtc: '2026-10-01T18:00:00.000Z',
  status: 'finished',
  knownAt: '2026-10-01T20:00:00.000Z',
  revision: 1,
};
const replay: EventRevision = {
  ...first,
  eventId: 'two',
  status: 'scheduled',
  kickoffUtc: '2026-10-10T18:00:00.000Z',
};
const moved: EventRevision = {
  ...replay,
  revision: 2,
  kickoffUtc: '2026-10-11T18:00:00.000Z',
  knownAt: '2026-10-08T12:00:00.000Z',
};
const score: ResultRevision = {
  eventKey: '["cup","one"]',
  availableAt: first.knownAt,
  revision: 1,
  goalsHome: 0,
  goalsAway: 1,
  halfHome: null,
  halfAway: null,
  shotsOnTargetHome: 0,
  shotsOnTargetAway: null,
  sourceHash: 'a'.repeat(64),
};
const correction: ResultRevision = {
  ...score,
  goalsHome: 1,
  availableAt: moved.knownAt,
  revision: 2,
  sourceHash: 'b'.repeat(64),
};

export const cupHistory = {
  events: [moved, first, replay, first],
  results: [correction, score, score],
  expected: [
    { asOf: '2026-10-07T12:00:00.000Z', events: [first, replay], results: [score] },
    // Schedule revisions are inclusive, result availability is strictly earlier.
    { asOf: moved.knownAt, events: [first, moved], results: [score] },
    { asOf: '2026-10-08T12:00:00.001Z', events: [first, moved], results: [correction] },
  ],
};

const original: Prediction = {
  eventKey: '["cup","two"]',
  asOf: '2026-10-07T12:00:00.000Z',
  kickoffUtc: replay.kickoffUtc,
  market: 'btts',
  modelHash: 'c'.repeat(64),
  featureHash: 'd'.repeat(64),
  probability: 0.4,
  reason: null,
};
export const scheduleCases = [
  { prediction: original, event: replay, expectedExclusion: null },
  { prediction: original, event: moved, expectedExclusion: 'rescheduled' },
  {
    prediction: original,
    event: { ...moved, kickoffUtc: null },
    expectedExclusion: 'unknown-kickoff',
  },
];
export const unknownKickoff = [
  { input: { ...original, kickoffUtc: null }, expectedValid: false },
  {
    input: { ...original, kickoffUtc: null, probability: null, reason: 'unknown-kickoff' },
    expectedValid: true,
  },
];
