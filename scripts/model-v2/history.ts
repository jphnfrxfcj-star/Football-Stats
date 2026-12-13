import type { EventRevision, Prediction, ResultRevision } from '../../src/analysis/v2/types';
import { eventSchema, parseAsOf, predictionSchema, resultSchema } from './contracts';

export function eventKey(event: Pick<EventRevision, 'provider' | 'eventId'>): string {
  return JSON.stringify([event.provider, event.eventId]);
}

export function predictionId(prediction: Prediction): string {
  const { eventKey, kickoffUtc, asOf, market, modelHash, featureHash } =
    predictionSchema.parse(prediction);
  return JSON.stringify([eventKey, kickoffUtc, asOf, market, modelHash, featureHash]);
}

function latestByKey<T extends { revision: number }>(
  rows: T[],
  keyOf: (row: T) => string,
): Map<string, T> {
  const revisions = new Map<string, string>();
  const latest = new Map<string, T>();
  for (const row of rows) {
    const key = keyOf(row);
    const revisionKey = JSON.stringify([key, row.revision]);
    const serialized = JSON.stringify(row);
    const previous = revisions.get(revisionKey);
    if (previous !== undefined && previous !== serialized) {
      throw new Error(`Conflicting revision ${revisionKey}`);
    }
    revisions.set(revisionKey, serialized);
    const current = latest.get(key);
    if (!current || row.revision > current.revision) latest.set(key, row);
  }
  return new Map([...latest].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
}

/** Published future fixtures are available for planning; outcomes are a separate view. */
export function eventsAsOf(events: EventRevision[], asOf: string): Map<string, EventRevision> {
  const cutoff = parseAsOf(asOf);
  return latestByKey(
    events.map((row) => eventSchema.parse(row)).filter((row) => row.knownAt <= cutoff),
    eventKey,
  );
}

export function completedResultsBefore(
  results: ResultRevision[],
  events: ReadonlyMap<string, EventRevision>,
  asOf: string,
): Map<string, ResultRevision> {
  const cutoff = parseAsOf(asOf);
  const known = latestByKey(
    results.map((row) => resultSchema.parse(row)).filter((row) => row.availableAt < cutoff),
    (row) => row.eventKey,
  );
  for (const [key, result] of known) {
    const event = events.get(key);
    if (
      !event ||
      event.knownAt > cutoff ||
      event.status !== 'finished' ||
      (event.kickoffUtc !== null && event.kickoffUtc >= result.availableAt) ||
      result.goalsHome === null ||
      result.goalsAway === null
    ) {
      known.delete(key);
    }
  }
  return known;
}

export function scheduleExclusion(
  prediction: Prediction,
  event: EventRevision,
): 'rescheduled' | 'unknown-kickoff' | null {
  if (prediction.eventKey !== eventKey(event)) throw new Error('Prediction and event do not match');
  if (prediction.kickoffUtc === null || event.kickoffUtc === null) return 'unknown-kickoff';
  return prediction.kickoffUtc === event.kickoffUtc ? null : 'rescheduled';
}
