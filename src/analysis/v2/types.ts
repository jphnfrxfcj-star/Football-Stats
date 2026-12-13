export type Coverage = 'complete' | 'partial' | 'unknown';

export interface EventRevision {
  provider: string;
  eventId: string;
  competitionId: string;
  season: string;
  homeId: string;
  awayId: string;
  kickoffUtc: string | null;
  status: 'scheduled' | 'live' | 'finished' | 'postponed' | 'cancelled';
  knownAt: string;
  revision: number;
}

export interface ResultRevision {
  eventKey: string;
  availableAt: string;
  revision: number;
  goalsHome: number | null;
  goalsAway: number | null;
  halfHome: number | null;
  halfAway: number | null;
  shotsOnTargetHome: number | null;
  shotsOnTargetAway: number | null;
  sourceHash: string;
}

export interface FeatureSnapshot {
  eventKey: string;
  asOf: string;
  schemaVersion: string;
  teamId: string;
  values: Record<string, number | boolean | null>;
  counts: Record<string, number>;
  coverage: Record<string, Coverage>;
  missingReasons: Record<string, string>;
  sourceHashes: Record<string, string>;
}

export interface Prediction {
  eventKey: string;
  kickoffUtc: string | null;
  asOf: string;
  market: string;
  modelHash: string;
  featureHash: string;
  probability: number | null;
  reason: string | null;
}

export interface PriceObservation {
  eventKey: string;
  bookmaker: string;
  market: string;
  decimal: number;
  observedAt: string | null;
  kind: 'feed' | 'snapshot';
  source: string;
}

export interface Evaluation {
  predictionId: string;
  settledAt: string;
  resultRevision: number | null;
  y: 0 | 1 | null;
  exclusionReason: string | null;
}
