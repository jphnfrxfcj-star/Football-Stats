import { z } from 'zod';
import { canonicalClubName } from '../../src/domain/club-names';
import { competitionLeague, competitions, type Division } from '../../src/domain/competitions';
import type { Fixture } from '../../src/domain/models';
import { ServiceError } from '../errors';
import { fixtureKey, freeTeam, type SourceDocument } from './free-football';

/** The Jupiler Pro League is not in the free plan. */
export const orgCodes: Partial<Record<Division, string>> = {
  E0: 'PL',
  SP1: 'PD',
  I1: 'SA',
  F1: 'FL1',
  D1: 'BL1',
  N1: 'DED',
  P1: 'PPL',
};
const score = z.object({
  home: z.number().int().nonnegative().nullable(),
  away: z.number().int().nonnegative().nullable(),
});
const payloadSchema = z.object({
  matches: z.array(
    z.object({
      id: z.number().int(),
      utcDate: z.string().datetime(),
      competition: z.object({ code: z.string() }),
      season: z.object({ startDate: z.string() }),
      status: z.enum([
        'SCHEDULED',
        'TIMED',
        'IN_PLAY',
        'PAUSED',
        'FINISHED',
        'SUSPENDED',
        'POSTPONED',
        'CANCELLED',
        'AWARDED',
      ]),
      homeTeam: z.object({ name: z.string() }),
      awayTeam: z.object({ name: z.string() }),
      score: z.object({
        fullTime: score,
        halfTime: score.optional(),
        duration: z.string().optional(),
      }),
    }),
  ),
});
export function orgUrl(year: number, division: Division) {
  return `https://api.football-data.org/v4/competitions/${orgCodes[division]}/matches?season=${year}`;
}
export function normalizeOrg(doc: SourceDocument, year: number, division: Division): Fixture[] {
  const parsed = payloadSchema.safeParse(JSON.parse(doc.text));
  if (!parsed.success)
    throw new ServiceError(
      'ORG_FORMAT_CHANGED',
      'De alternatieve databron heeft een onbekend formaat.',
    );
  // Creating a formatter costs more than using it hundreds of times.
  const localDay = new Intl.DateTimeFormat('en-GB', {
    timeZone: competitions[division].timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return parsed.data.matches.map((m) => {
    if (
      m.competition.code !== orgCodes[division] ||
      Number(m.season.startDate.slice(0, 4)) !== year
    )
      throw new ServiceError(
        'ORG_FORMAT_CHANGED',
        'De alternatieve databron bevat een andere competitie of een ander seizoen.',
      );
    const home = freeTeam(canonicalClubName(m.homeTeam.name) ?? m.homeTeam.name);
    const away = freeTeam(canonicalClubName(m.awayTeam.name) ?? m.awayTeam.name);

    const status: Fixture['status'] =
      m.status === 'FINISHED'
        ? 'finished'
        : ['IN_PLAY', 'PAUSED'].includes(m.status)
          ? 'live'
          : ['POSTPONED', 'SUSPENDED'].includes(m.status)
            ? 'postponed'
            : ['CANCELLED', 'AWARDED'].includes(m.status)
              ? 'cancelled'
              : 'scheduled';
    const observed = status === 'finished' || status === 'live';
    const parts = Object.fromEntries(
      localDay.formatToParts(new Date(m.utcDate)).map((p) => [p.type, p.value]),
    );
    const sourceDate = `${parts.year}-${parts.month}-${parts.day}`;
    const key = fixtureKey(year, home, away, division, sourceDate);
    return {
      id: `free-fixture-${key}`,
      refs: [
        { provider: 'free-football', externalId: key },
        { provider: 'football-data-org', externalId: String(m.id) },
      ],
      league: competitionLeague(division),
      home,
      away,
      kickoff: m.utcDate,
      kickoffKnown: m.status !== 'SCHEDULED',
      sourceDate,
      venue: null,
      status,
      homeGoals: observed ? m.score.fullTime.home : null,
      awayGoals: observed ? m.score.fullTime.away : null,
      halfHomeGoals: observed ? (m.score.halfTime?.home ?? null) : null,
      halfAwayGoals: observed ? (m.score.halfTime?.away ?? null) : null,
      statistics: null,
      availability: { status: 'fallback', source: 'Football-data.org', updatedAt: doc.fetchedAt },
      provenance: {
        sources: [
          { name: 'football-data-org', url: orgUrl(year, division), fetchedAt: doc.fetchedAt },
        ],
        fields: {
          kickoff: 'football-data-org',
          ...(observed ? { score: 'football-data-org', halfTime: 'football-data-org' } : {}),
        },
        conflicts: [],
      },
    };
  });
}
export async function downloadOrg(url: string, key: string): Promise<SourceDocument> {
  let response: Response;
  try {
    response = await fetch(url, {
      headers: { 'X-Auth-Token': key },
      redirect: 'error',
      signal: AbortSignal.timeout(12000),
    });
  } catch {
    throw new ServiceError(
      'ORG_UNAVAILABLE',
      'De alternatieve databron is tijdelijk niet bereikbaar.',
    );
  }
  if (!response.ok)
    throw new ServiceError(
      response.status === 429
        ? 'ORG_RATE_LIMIT'
        : [401, 403].includes(response.status)
          ? 'ORG_AUTH_FAILED'
          : 'ORG_UNAVAILABLE',
      'De alternatieve databron kan momenteel geen gegevens leveren.',
    );
  return { text: await response.text(), fetchedAt: new Date().toISOString() };
}

/** Reads one normalized football-data.org season; failures resolve to an empty list. */
export type OrgSeasonReader = (division: Division) => Promise<Fixture[]>;

/**
 * Complete unknown kickoffs with a confirmed football-data.org time ("TIMED").
 * The second source only fills a gap: it never replaces a kickoff that is already known,
 * never creates a fixture and never changes a score.
 */
export function fillKickoffs(rows: Fixture[], org: readonly Fixture[]): Fixture[] {
  const confirmed = new Map(
    org.filter((f) => f.status === 'scheduled' && f.kickoffKnown).map((f) => [f.id, f]),
  );
  return rows.map((f) => {
    const source = confirmed.get(f.id);
    if (f.status !== 'scheduled' || f.kickoffKnown !== false || !source) return f;
    const conflicts = [...(f.provenance?.conflicts ?? [])];
    if (f.sourceDate !== source.sourceDate)
      conflicts.push(
        'De datum is aangevuld uit Football-data.org; de eerste bron gaf een andere dag.',
      );
    return {
      ...f,
      kickoff: source.kickoff,
      kickoffKnown: true,
      sourceDate: source.sourceDate,
      refs: [...new Map([...f.refs, ...source.refs].map((r) => [r.provider, r])).values()],
      provenance: {
        sources: [...(f.provenance?.sources ?? []), ...(source.provenance?.sources ?? [])],
        fields: { ...(f.provenance?.fields ?? {}), kickoff: 'football-data-org' },
        conflicts,
      },
    };
  });
}

type OrgCache = <T>(key: string, ttl: number, load: () => Promise<T>) => Promise<T>;
/** Shared, rate-limited reader for the current season; without a key it reads nothing. */
export function orgSeasonReader(
  year: number,
  key: string | undefined,
  cache: OrgCache,
  allow: () => Promise<boolean>,
): OrgSeasonReader | undefined {
  if (!key) return undefined;
  return async (division) => {
    if (!orgCodes[division]) return [];
    const doc = await cache<SourceDocument>(
      `football-data-org:v1:${year}:${division}`,
      900,
      async () => {
        if (!(await allow()))
          throw new ServiceError(
            'ORG_RATE_LIMIT',
            'De alternatieve databron wordt tijdelijk begrensd.',
          );
        return downloadOrg(orgUrl(year, division), key);
      },
    );
    return normalizeOrg(doc, year, division);
  };
}
