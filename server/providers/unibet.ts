import { isUpcoming } from '../../src/analysis/recap';
import { measurePhase } from '../timing';
import { BusyError } from '../errors';
import {
  competitions,
  divisions,
  fixtureDivision,
  type Division,
} from '../../src/domain/competitions';
import { z } from 'zod';
import { canonicalClubName } from '../../src/domain/club-names';
import type { OddsQuote, OddsSnapshot } from '../../src/domain/spotlight';
import type { FootballService } from '../service';
import type { Fixture } from '../../src/domain/models';
const root = 'https://eu.offering-api.kambicdn.com/offering/v2018/ubbe/';
const eventSchema = z.object({
  id: z.number().int(),
  homeName: z.string(),
  awayName: z.string(),
  start: z.string().datetime(),
  state: z.string(),
  sport: z.string(),
  groupId: z.number(),
});
const offerSchema = z.object({
  eventId: z.number(),
  criterion: z.object({ id: z.number() }),
  tags: z.array(z.string()).optional(),
  outcomes: z.array(
    z.object({
      id: z.number(),
      odds: z.number().optional(),
      line: z.number().optional(),
      type: z.string(),
      status: z.string(),
      changedDate: z.string().datetime().optional(),
    }),
  ),
});
// A broken item cannot invalidate unrelated events or markets. A completely
// invalid non-empty collection must still fail instead of caching an empty feed.
function validRows<T>(rows: unknown[], schema: z.ZodType<T>, collection: string): T[] {
  const valid = rows.flatMap((row) => {
    const parsed = schema.safeParse(row);
    return parsed.success ? [parsed.data] : [];
  });
  if (rows.length && !valid.length) throw new FeedError('schema');
  if (valid.length < rows.length)
    console.warn('Unibet skipped malformed items', {
      collection,
      skipped: rows.length - valid.length,
    });
  return valid;
}

/**
 * `scoped`: the events come from one of our own league lists (or an event chosen from
 * it), so the league is already known; Belgium has no pinned Kambi group id.
 */
export function normalizeUnibet(raw: unknown, now = Date.now(), scoped = false): OddsQuote[] {
  const body = z
    .object({ events: z.array(z.unknown()), betOffers: z.array(z.unknown()) })
    .parse(raw);
  const quotes: OddsQuote[] = [];
  const offers = validRows(body.betOffers, offerSchema, 'offers');
  for (const event of validRows(body.events, eventSchema, 'events')) {
    if (
      event.sport !== 'FOOTBALL' ||
      (!scoped && !Object.values(competitions).some((c) => c.group === event.groupId)) ||
      event.state !== 'NOT_STARTED' ||
      Date.parse(event.start) <= now
    )
      continue;
    const home = canonicalClubName(event.homeName),
      away = canonicalClubName(event.awayName);
    if (!home || !away) continue;
    for (const offer of offers.filter((o) => o.eventId === event.id))
      for (const o of offer.outcomes) {
        if (o.status !== 'OPEN' || !Number.isFinite(o.odds) || o.odds! <= 1000) continue;
        let market: string | undefined;
        // Reviewed Belgian criterion IDs: never map card/corner/team/half markets by a loose label.
        if (offer.criterion.id === 1001159858)
          market = ({ OT_ONE: 'home', OT_CROSS: 'draw', OT_TWO: 'away' } as Record<string, string>)[
            o.type
          ];
        if (offer.criterion.id === 1001159926) {
          if (o.type === 'OT_OVER')
            market = (
              { 500: 'over05', 1500: 'over15', 2500: 'over25', 3500: 'over35' } as Record<
                number,
                string
              >
            )[o.line ?? -1];
          if (o.type === 'OT_UNDER' && o.line === 2500) market = 'under25';
        }
        if (offer.criterion.id === 1001642858 && o.type === 'OT_YES') market = 'btts';
        if (!market) continue;
        quotes.push({
          home,
          away,
          date: event.start.slice(0, 10),
          kickoff: event.start,
          market,
          bookmaker: 'Unibet België',
          decimal: o.odds! / 1000,
          updatedAt: o.changedDate ?? null,
          observedAt: new Date(now).toISOString(),
          eventId: String(event.id),
          outcomeId: String(o.id),
          betBuilderEligible: offer.tags?.includes('BET_BUILDER') ?? false,
        });
      }
  }
  return quotes;
}
class FeedError extends Error {
  constructor(readonly reason: string) {
    super('Unibet feed unavailable');
  }
}
async function read(path: string) {
  try {
    const r = await fetch(`${root}${path}?lang=en_GB&market=BE`, {
      signal: AbortSignal.timeout(6000),
    });
    if (!r.ok) throw new FeedError(`http-${r.status}`);
    const text = await r.text();
    if (text.length > 5000000) throw new FeedError('size');
    return JSON.parse(text) as unknown;
  } catch (error) {
    if (error instanceof FeedError) throw error;
    if (error instanceof SyntaxError) throw new FeedError('json');
    throw new FeedError(
      error instanceof Error && error.name === 'TimeoutError' ? 'timeout' : 'network',
    );
  }
}

/** How long the last successful Unibet read may stand in for a failing feed. */
export const LAST_GOOD_SECONDS = 6 * 3600;
// Log only reviewed codes. Never forward provider payloads, URLs or cache errors.
async function cachedFeed<T>(
  service: FootballService,
  division: Division,
  stage: 'list' | 'event',
  key: string,
  load: () => Promise<T>,
  knownMiss = false,
) {
  // Every successful source read also refreshes a longer-lived copy. When the feed refuses
  // (for example HTTP 410) or another instance holds the lock, that copy is served instead.
  // Quotes keep their original observation time, so the app can label them as older.
  const lastGood = `${key}:last-good`;
  const remember = async () => {
    const data = await load();
    await service.repo?.cache?.(lastGood, data, LAST_GOOD_SECONDS).catch(() => undefined);
    return data;
  };
  try {
    return await service.cached(key, 300, remember, 'provider_cache', knownMiss);
  } catch (error) {
    const stale = await service.repo?.cached?.<T>(lastGood).catch(() => null);
    if (stale != null) {
      console.warn('Unibet served last good copy', { division, stage });
      return stale;
    }
    const reason =
      error instanceof FeedError
        ? error.reason
        : error instanceof z.ZodError
          ? 'schema'
          : error instanceof BusyError
            ? 'busy'
            : 'cache-or-internal';
    console.warn('Unibet request failed', { division, stage, reason });
    throw new Error('Unibet feed unavailable');
  }
}

// List responses already contain the match result market for many future dates.
// Capture observation time on the source read, never when serving the cache.
function listPrices(event: Event, offers: unknown): OddsQuote[] {
  if (!Array.isArray(offers)) return [];
  for (const raw of offers) {
    const parsed = offerSchema.safeParse(raw);
    if (
      !parsed.success ||
      parsed.data.eventId !== event.id ||
      parsed.data.criterion.id !== 1001159858
    )
      continue;
    const quotes = normalizeUnibet({ events: [event], betOffers: [parsed.data] }, Date.now(), true);
    if (quotes.length === 3 && new Set(quotes.map((q) => q.market)).size === 3) return quotes;
  }
  return [];
}

const supportedDivisions = divisions.filter((division) => competitions[division].unibet !== null);
const listKey = (division: Division) => `odds:unibet-be:list:v2:${competitions[division].unibet}`;

/**
 * Program prices from league lists that are already stored and still valid. One cache read,
 * never a lock, a wait or a bookmaker request. A missing, expired or unreadable list simply
 * leaves those fixtures without stored prices; the regular odds request covers them.
 */
export async function storedListPrices(service: FootballService, fixtures: Fixture[]) {
  const now = Date.now();
  const upcoming = fixtures.filter((f) => f.kickoffKnown !== false && Date.parse(f.kickoff) > now);
  const divisions = [...new Set(upcoming.map(fixtureDivision))].filter((d) =>
    supportedDivisions.includes(d),
  );
  const keys = divisions.map(listKey);
  const missing = keys.length > 1 ? await service.repo.preloadProviderCache?.(keys) : undefined;
  const lists = await Promise.all(
    divisions.map(async (division) => {
      if (missing?.has(listKey(division))) return [];
      const events = await service.repo.cached<(Event & { prices: OddsQuote[] })[]>(
        listKey(division),
      );
      return events ?? [];
    }),
  );
  const events = lists.flat().filter((e) => e.state === 'NOT_STARTED' && Date.parse(e.start) > now);
  const quotes: OddsQuote[] = [];
  let covered = 0;
  for (const fixture of upcoming) {
    const event = events.find((e) => matchesFixture(e, fixture));
    // Only a complete 1/X/2 set from the list counts; listPrices already enforces this.
    if (event?.prices?.length === 3) {
      quotes.push(...event.prices);
      covered++;
    }
  }
  return { quotes, complete: upcoming.length > 0 && covered === upcoming.length };
}

function leagueEvents(service: FootballService, division: Division, knownMiss = false) {
  const { unibet: path, group } = competitions[division];
  if (!path) return Promise.resolve([]);
  return cachedFeed(
    service,
    division,
    'list',
    listKey(division),
    async () => {
      const { events } = z
        .object({ events: z.array(z.unknown()) })
        .parse(await read(`listView/${path}/all/matches.json`));
      return validRows(
        events,
        z.object({ event: eventSchema, betOffers: z.unknown().optional() }),
        'list',
      )
        .filter(
          ({ event }) => (group === null || event.groupId === group) && event.sport === 'FOOTBALL',
        )
        .map(({ event, betOffers }) => ({ ...event, prices: listPrices(event, betOffers) }));
    },
    knownMiss,
  );
}

const refused = (event: Event & { prices?: OddsQuote[] }) =>
  (event.prices ?? []).some(
    (q) => Date.now() - (Date.parse(q.observedAt ?? '') || Date.now()) > 600000,
  );

/** A league list covers multiple dates. Reuse each list for optional detail warming. */
export async function prepareListOdds(
  service: FootballService,
  fixtures: Fixture[],
  details = false,
) {
  const now = Date.now();
  const eligible = fixtures.filter((f) => isUpcoming(f, now));
  const requested = [...new Set(eligible.map(fixtureDivision))].filter((d) =>
    supportedDivisions.includes(d),
  );
  const events = new Map<Division, Event[]>();
  let misses: Set<string> | undefined;
  if (requested.length > 1) {
    try {
      misses = await service.repo?.preloadProviderCache?.(requested.map(listKey));
    } catch {
      console.warn('Unibet bulk cache read failed');
    }
  }
  let failed = 0;
  for (let i = 0; i < requested.length; i += 2) {
    const results = await Promise.allSettled(
      requested
        .slice(i, i + 2)
        .map((division) => leagueEvents(service, division, misses?.has(listKey(division)))),
    );
    results.forEach((result, index) => {
      if (result.status === 'rejected') failed++;
      // A list from the last good copy: the feed refuses, so its matches have nothing new.
      else if (result.value.some((e) => refused(e))) failed++;
      else if (details) events.set(requested[i + index], result.value);
    });
  }
  const summary = { lists: requested.length, failed };
  if (!details) return summary;
  // Limit provider work even if a busy week contains rescheduled fixtures or duplicate rows.
  const selected = new Map<number, { division: Division; event: Event }>();
  const cutoff = Date.now();
  for (const fixture of eligible.sort((a, b) => Date.parse(a.kickoff) - Date.parse(b.kickoff))) {
    const division = fixtureDivision(fixture);
    const event = events
      .get(division)
      ?.find(
        (e) =>
          e.state === 'NOT_STARTED' && Date.parse(e.start) > cutoff && matchesFixture(e, fixture),
      );
    if (event) selected.set(event.id, { division, event });
    if (selected.size === 60) break;
  }
  const result = await boardQuotes(service, [...selected.values()]);
  return {
    ...summary,
    events: selected.size,
    failedEvents: result.failed,
    quotes: result.quotes.length,
  };
}

type Event = z.infer<typeof eventSchema>;
function matchesFixture(event: Event, fixture: Fixture) {
  const home = canonicalClubName(event.homeName),
    away = canonicalClubName(event.awayName);
  return (
    fixture.kickoffKnown !== false &&
    ((group: number | null) => group === null || group === event.groupId)(
      competitions[fixtureDivision(fixture)].group,
    ) &&
    home !== null &&
    away !== null &&
    home === canonicalClubName(fixture.home.name) &&
    away === canonicalClubName(fixture.away.name) &&
    Math.abs(Date.parse(event.start) - Date.parse(fixture.kickoff)) <= 60000
  );
}

const eventKey = (event: Event) => `odds:unibet-be:event:v3:${event.id}`;

// Keep the existing provider limit, without occupying a slot during database I/O.
function eventQueue() {
  let free = 3;
  const waiting: Array<() => void> = [];
  return async (event: Event) => {
    if (free > 0) free--;
    else await new Promise<void>((resolve) => waiting.push(resolve));
    try {
      return normalizeUnibet(await read(`betoffer/event/${event.id}.json`), Date.now(), true);
    } finally {
      const next = waiting.shift();
      if (next) next();
      else free++;
    }
  };
}

function eventQuotes(
  service: FootballService,
  division: Division,
  event: Event,
  fetchEvent = eventQueue(),
  knownMiss = false,
) {
  return cachedFeed(
    service,
    division,
    'event',
    eventKey(event),
    () => fetchEvent(event),
    knownMiss,
  );
}

async function boardQuotes(
  service: FootballService,
  upcoming: { division: Division; event: Event }[],
) {
  const fetchEvent = eventQueue();
  let misses: Set<string> | undefined;
  if (upcoming.length > 1 && service.repo?.preloadProviderCache) {
    const keys = upcoming.map(({ event }) => eventKey(event));
    try {
      misses = await measurePhase('cache_read', () => service.repo.preloadProviderCache(keys));
    } catch {
      // A bulk read is an optimization. Individual entries may still be available.
      console.warn('Unibet bulk cache read failed');
    }
  }
  const results: OddsQuote[][] = [];
  let cursor = 0,
    failed = 0;
  async function worker() {
    while (cursor < upcoming.length) {
      const index = cursor++;
      const { division, event } = upcoming[index];
      try {
        results[index] = await eventQuotes(
          service,
          division,
          event,
          fetchEvent,
          misses?.has(eventKey(event)),
        );
      } catch {
        failed++;
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(9, upcoming.length) }, worker));
  return { quotes: results.flat(), failed };
}

// Prices observed more than ten minutes ago come from the last good copy of a failing feed.
function olderNote(quotes: OddsQuote[], now = Date.now()) {
  const oldest = Math.min(...quotes.map((q) => Date.parse(q.observedAt ?? '') || now));
  return now - oldest > 600000
    ? ` Unibet antwoordt tijdelijk niet; een deel van de prijzen is eerder opgehaald (oudste ${new Date(oldest).toLocaleTimeString('nl-BE', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Brussels' })}).`
    : '';
}
export async function unibetOdds(
  service: FootballService,
  fixtures?: Fixture[],
  mode: 'full' | 'program' = 'full',
): Promise<OddsSnapshot> {
  const load = async (): Promise<OddsSnapshot> => {
    const now = Date.now();
    const requested = fixtures
      ? [...new Set(fixtures.map(fixtureDivision))].filter((d) => supportedDivisions.includes(d))
      : supportedDivisions;
    const lists = await Promise.allSettled(
      requested.map(async (division) => {
        const events = await leagueEvents(service, division);
        const upcoming = events.filter(
          (e) => e.state === 'NOT_STARTED' && Date.parse(e.start) > now,
        );
        const selected = upcoming.filter((e) =>
          fixtures
            ? fixtures.some((f) => matchesFixture(e, f))
            : Date.parse(e.start) < now + 8 * 86400000,
        );
        if (fixtures && !selected.length)
          console.info('Unibet no matching event', { division, upcoming: upcoming.length });
        // Club names are never guessed: list the ones still missing an alias.
        const unmapped = [
          ...new Set(
            upcoming
              .flatMap((e) => [e.homeName, e.awayName])
              .filter((name) => canonicalClubName(name) === null),
          ),
        ];
        if (unmapped.length) console.warn('Unibet club not mapped', { division, unmapped });
        return selected.map((event) => ({ event, division }));
      }),
    );
    const failedLists = lists.filter((r) => r.status === 'rejected').length;
    if (failedLists && failedLists === lists.length) throw new Error('Unibet leagues unavailable');
    const upcoming = lists
      .flatMap((r) => (r.status === 'fulfilled' ? r.value : []))
      .sort((a, b) => Date.parse(a.event.start) - Date.parse(b.event.start))
      .slice(0, fixtures ? fixtures.length : 24);
    const listed = mode === 'program' ? upcoming.flatMap(({ event }) => event.prices) : [];
    const missing =
      mode === 'program' ? upcoming.filter(({ event }) => !event.prices.length) : upcoming;
    const { quotes, failed } = await boardQuotes(service, missing);
    if (upcoming.length && failed === upcoming.length) throw new Error('Unibet events unavailable');
    return {
      source: 'Unibet België · openbare sportsbookfeed',
      kind: 'feed',
      fetchedAt: new Date().toISOString(),
      quotes: [...listed, ...quotes],
      message: `Unibet België: beschikbare pre-matchprijzen voor de komende acht dagen, maximaal elke vijf minuten opgehaald. Quoteringstijdstip is de laatste prijswijziging. Geen automatische betbuilderprijs.${failed || failedLists ? ' Sommige wedstrijden konden niet worden opgehaald.' : ''}${olderNote([...listed, ...quotes])}`,
    };
  };
  return fixtures || mode === 'program' ? load() : service.cached('odds:unibet-be:v4', 300, load);
}

/** Fetch only the opened match; unrelated event failures must not remove its odds. */
export async function unibetMatchOdds(
  service: FootballService,
  fixture: Fixture,
): Promise<OddsSnapshot> {
  const division = fixtureDivision(fixture);
  const events = await leagueEvents(service, division);
  const event = events.find(
    (e) =>
      e.state === 'NOT_STARTED' && Date.parse(e.start) > Date.now() && matchesFixture(e, fixture),
  );
  const quotes = event ? await eventQuotes(service, division, event) : [];
  return {
    source: 'Unibet België · openbare sportsbookfeed',
    kind: 'feed',
    fetchedAt: new Date().toISOString(),
    quotes,
    message: event
      ? 'Beschikbare Unibet-prijzen voor deze wedstrijd, maximaal elke vijf minuten opgehaald. De bookmaker bevestigt de actuele prijs.'
      : 'Unibet levert momenteel geen gekoppelde pre-matchprijzen voor deze wedstrijd.',
  };
}

// Share transport bounds and event validation, not the domestic competition allowlist.
export { read as readUnibetFeed, eventSchema as unibetEventSchema };
