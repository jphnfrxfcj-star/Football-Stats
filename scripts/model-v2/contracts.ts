import { z } from 'zod';
import type {
  Evaluation,
  EventRevision,
  FeatureSnapshot,
  Prediction,
  PriceObservation,
  ResultRevision,
} from '../../src/analysis/v2/types';

const id = z
  .string()
  .min(1)
  .refine((value) => value === value.trim());
const hash = z.string().regex(/^[a-f0-9]{64}$/);
const instant = z
  .string()
  .datetime({ precision: 3 })
  .refine((value) => {
    const time = Date.parse(value);
    return Number.isFinite(time) && new Date(time).toISOString() === value;
  }, 'Expected canonical UTC timestamp');
const count = z.number().int().nonnegative().safe();
const score = count.nullable();
const eventKey = z.string().refine((value) => {
  try {
    const parts: unknown = JSON.parse(value);
    return z.tuple([id, id]).safeParse(parts).success && JSON.stringify(parts) === value;
  } catch {
    return false;
  }
}, 'Expected a canonical provider and event ID pair');

export const eventSchema = z
  .object({
    provider: id,
    eventId: id,
    competitionId: id,
    season: id,
    homeId: id,
    awayId: id,
    kickoffUtc: instant.nullable(),
    status: z.enum(['scheduled', 'live', 'finished', 'postponed', 'cancelled']),
    knownAt: instant,
    revision: count,
  })
  .strict()
  .refine((event) => event.homeId !== event.awayId) satisfies z.ZodType<EventRevision>;

export const resultSchema = z
  .object({
    eventKey,
    availableAt: instant,
    revision: count,
    goalsHome: score,
    goalsAway: score,
    halfHome: score,
    halfAway: score,
    shotsOnTargetHome: score,
    shotsOnTargetAway: score,
    sourceHash: hash,
  })
  .strict()
  .refine(
    (result) =>
      (result.halfHome === null ||
        result.goalsHome === null ||
        result.halfHome <= result.goalsHome) &&
      (result.halfAway === null ||
        result.goalsAway === null ||
        result.halfAway <= result.goalsAway),
    'Half-time scores cannot exceed full-time scores',
  ) satisfies z.ZodType<ResultRevision>;

export const featureSchema = z
  .object({
    eventKey,
    asOf: instant,
    schemaVersion: id,
    teamId: id,
    values: z.record(id, z.union([z.number().finite(), z.boolean(), z.null()])),
    counts: z.record(id, count),
    coverage: z.record(id, z.enum(['complete', 'partial', 'unknown'])),
    missingReasons: z.record(id, id),
    sourceHashes: z.record(id, hash),
  })
  .strict()
  .refine(
    (snapshot) =>
      Object.entries(snapshot.values).every(
        ([name, value]) => value !== null || Object.hasOwn(snapshot.missingReasons, name),
      ),
    'Missing feature values require a reason',
  ) satisfies z.ZodType<FeatureSnapshot>;

export const predictionSchema = z
  .object({
    eventKey,
    kickoffUtc: instant.nullable(),
    asOf: instant,
    market: id,
    modelHash: hash,
    featureHash: hash,
    probability: z.number().finite().min(0).max(1).nullable(),
    reason: id.nullable(),
  })
  .strict()
  .refine(
    (prediction) =>
      prediction.probability === null
        ? prediction.reason !== null
        : prediction.reason === null &&
          prediction.kickoffUtc !== null &&
          prediction.asOf < prediction.kickoffUtc,
    'Probabilities require a known future kickoff; abstentions require a reason',
  ) satisfies z.ZodType<Prediction>;

export const priceSchema = z
  .object({
    eventKey,
    bookmaker: id,
    market: id,
    decimal: z.number().finite().gt(1),
    observedAt: instant.nullable(),
    kind: z.enum(['feed', 'snapshot']),
    source: id,
  })
  .strict()
  .refine(
    (price) => price.kind !== 'feed' || price.observedAt !== null,
    'Feed prices require the actual observation time',
  ) satisfies z.ZodType<PriceObservation>;

export const evaluationSchema = z
  .object({
    predictionId: id,
    settledAt: instant,
    resultRevision: count.nullable(),
    y: z.union([z.literal(0), z.literal(1), z.null()]),
    exclusionReason: id.nullable(),
  })
  .strict()
  .refine(
    (evaluation) =>
      evaluation.y === null
        ? evaluation.exclusionReason !== null
        : evaluation.exclusionReason === null && evaluation.resultRevision !== null,
    'An evaluated outcome requires a result revision; exclusions require a reason',
  ) satisfies z.ZodType<Evaluation>;

export const parseAsOf = (value: string) => instant.parse(value);
