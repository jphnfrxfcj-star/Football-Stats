import { describe, expect, it } from 'vitest';
import type { EventRevision, Prediction, ResultRevision } from '../../src/analysis/v2/types';
import {
  eventSchema,
  featureSchema,
  predictionSchema,
  priceSchema,
  resultSchema,
} from '../../scripts/model-v2/contracts';
import {
  completedResultsBefore,
  eventKey,
  eventsAsOf,
  predictionId,
  scheduleExclusion,
} from '../../scripts/model-v2/history';

const asOf = '2026-10-10T12:00:00.000Z';
const hash = 'a'.repeat(64);
const event: EventRevision = {
  provider: 'cup-feed',
  eventId: 'round-1',
  competitionId: 'cup',
  season: '2026',
  homeId: 'a',
  awayId: 'b',
  kickoffUtc: '2026-10-09T18:00:00.000Z',
  status: 'finished',
  knownAt: '2026-10-09T20:00:00.000Z',
  revision: 1,
};
const future: EventRevision = {
  ...event,
  eventId: 'round-2',
  kickoffUtc: '2026-10-11T18:00:00.000Z',
  status: 'scheduled',
};
const result: ResultRevision = {
  eventKey: eventKey(event),
  availableAt: event.knownAt,
  revision: 1,
  goalsHome: 0,
  goalsAway: 1,
  halfHome: null,
  halfAway: null,
  shotsOnTargetHome: 0,
  shotsOnTargetAway: null,
  sourceHash: hash,
};
const prediction: Prediction = {
  eventKey: eventKey(future),
  kickoffUtc: future.kickoffUtc,
  asOf,
  market: 'btts',
  modelHash: hash,
  featureHash: hash,
  probability: 0.4,
  reason: null,
};

describe('Model 2.0 data contract', () => {
  it('deduplicates revisions while keeping repeat cup encounters and providers separate', () => {
    const otherFeed = { ...event, provider: 'second-feed' };
    const fixtures = [event, event, future, otherFeed];
    const snapshot = eventsAsOf(fixtures, asOf);
    expect(snapshot.size).toBe(3);
    expect([...snapshot]).toEqual([...eventsAsOf(fixtures.reverse(), asOf)]);
    expect(() => eventsAsOf([event, { ...event, homeId: 'different' }], asOf)).toThrow(
      'Conflicting revision',
    );
    expect(completedResultsBefore([result, result], snapshot, asOf).size).toBe(1);
  });

  it('keeps past result inputs stable when later results or corrections change', () => {
    const later = '2026-10-12T12:00:00.000Z';
    const fixtureView = eventsAsOf([event, future], asOf);
    const correction = { ...result, revision: 2, availableAt: later, goalsHome: 2 };
    const futureResult = { ...correction, eventKey: eventKey(future) };
    const baseline = completedResultsBefore([result], fixtureView, asOf);
    expect(completedResultsBefore([correction, result, futureResult], fixtureView, asOf)).toEqual(
      baseline,
    );
    expect(completedResultsBefore([{ ...result, availableAt: asOf }], fixtureView, asOf).size).toBe(
      0,
    );
    expect(
      completedResultsBefore([correction, result], fixtureView, '2026-10-13T00:00:00.000Z').get(
        result.eventKey,
      )?.goalsHome,
    ).toBe(2);
  });

  it('preserves a prediction made before a postponement and marks its exclusion', () => {
    const moved = {
      ...future,
      kickoffUtc: '2026-10-14T18:00:00.000Z',
      knownAt: '2026-10-10T13:00:00.000Z',
      revision: 2,
    };
    expect(eventsAsOf([moved, future], asOf).get(eventKey(future))).toEqual(future);
    expect(eventsAsOf([future, moved], moved.knownAt).get(eventKey(future))).toEqual(moved);
    expect(predictionId({ ...prediction })).toBe(predictionId(prediction));
    expect(predictionId({ ...prediction, kickoffUtc: moved.kickoffUtc })).not.toBe(
      predictionId(prediction),
    );
    expect(scheduleExclusion(prediction, moved)).toBe('rescheduled');
    expect(scheduleExclusion(prediction, { ...moved, kickoffUtc: null })).toBe('unknown-kickoff');
  });

  it('preserves reported zeroes and keeps missing data explicit', () => {
    expect(resultSchema.parse(result)).toEqual(result);
    expect(
      completedResultsBefore([{ ...result, goalsAway: null }], eventsAsOf([event], asOf), asOf)
        .size,
    ).toBe(0);
    const unknownKickoff = { ...prediction, kickoffUtc: null };
    expect(predictionSchema.safeParse(unknownKickoff).success).toBe(false);
    expect(
      predictionSchema.safeParse({
        ...unknownKickoff,
        probability: null,
        reason: 'unknown-kickoff',
      }).success,
    ).toBe(true);
    const feature = {
      eventKey: eventKey(future),
      asOf,
      schemaVersion: '1',
      teamId: future.homeId,
      values: { shotsOnTarget: 0, restHours: null },
      counts: { shotsOnTarget: 1 },
      coverage: { calendar: 'unknown' },
      missingReasons: { restHours: 'calendar-incomplete' },
      sourceHashes: { results: hash },
    };
    expect(featureSchema.parse(feature)).toEqual(feature);
    expect(featureSchema.safeParse({ ...feature, missingReasons: {} }).success).toBe(false);
  });

  it('rejects invalid time, probabilities and feed prices without observation time', () => {
    expect(eventSchema.safeParse({ ...event, knownAt: '2026-02-30T00:00:00.000Z' }).success).toBe(
      false,
    );
    expect(eventSchema.safeParse({ ...event, knownAt: '2026-10-09' }).success).toBe(false);
    expect(predictionSchema.safeParse({ ...prediction, probability: 40 }).success).toBe(false);
    expect(predictionSchema.safeParse({ ...prediction, kickoffUtc: asOf }).success).toBe(false);
    const price = {
      eventKey: prediction.eventKey,
      market: prediction.market,
      bookmaker: 'example',
      decimal: 2,
      observedAt: null,
      source: 'test',
    };
    expect(priceSchema.safeParse({ ...price, kind: 'feed' }).success).toBe(false);
    expect(priceSchema.parse({ ...price, kind: 'snapshot' }).observedAt).toBeNull();
  });
});
