import { z } from 'zod';
import { eventSchema, parseAsOf } from '../contracts';
import { eventsAsOf, eventKey } from '../history';
import type { Coverage, EventRevision } from '../../../src/analysis/v2/types';

const side = z.object({
  homeAway: z.enum(['home', 'away']),
  team: z.object({ id: z.string().min(1), displayName: z.string().min(1) }),
});
const feed = z.object({
  leagues: z.array(z.object({ slug: z.string().min(1) })).length(1),
  events: z.array(
    z.object({
      season: z.object({ year: z.number().int() }),
      id: z.string().min(1),
      date: z.string().datetime({ offset: true }).nullable(),
      status: z.object({ type: z.object({ name: z.string() }) }),
      competitions: z
        .array(
          z.object({
            timeValid: z.boolean(),
            neutralSite: z.boolean().optional(),
            competitors: z.array(side).length(2),
          }),
        )
        .length(1),
    }),
  ),
});
const statuses: Record<string, EventRevision['status']> = {
  STATUS_FULL_TIME: 'finished',
  STATUS_FINAL_AET: 'finished',
  STATUS_FINAL_PEN: 'finished',
  STATUS_SCHEDULED: 'scheduled',
  STATUS_POSTPONED: 'postponed',
  STATUS_CANCELED: 'cancelled',
  STATUS_CANCELLED: 'cancelled',
  STATUS_IN_PROGRESS: 'live',
};

export interface CalendarEntry {
  event: EventRevision;
  extraTime: boolean | null;
  neutral: boolean | null;
}

export function importScoreboard(
  raw: unknown,
  competitionId: string,
  knownAt: string,
  revision: number,
) {
  const data = feed.parse(raw);
  if (data.leagues[0].slug !== competitionId) throw new Error('Unexpected ESPN competition');
  return data.events.map((row) => {
    const game = row.competitions[0];
    const team = (role: 'home' | 'away') => {
      const club = game.competitors.find((c) => c.homeAway === role);
      if (!club) throw new Error('Missing fixture side');
      return 'espn:' + club.team.id;
    };
    const status = row.status.type.name;
    const utc = row.date ? new Date(row.date).toISOString() : null;
    if (!utc) throw new Error('Missing calendar date');
    const season = competitionId.endsWith('_qual')
      ? row.season.year
      : Number(utc.slice(0, 4)) - (Number(utc.slice(5, 7)) < 7 ? 1 : 0);
    const event = eventSchema.parse({
      provider: 'espn',
      eventId: row.id,
      competitionId,
      season: String(season),
      homeId: team('home'),
      awayId: team('away'),
      kickoffUtc: game.timeValid ? utc : null,
      knownAt,
      revision,
      status: statuses[status],
    });
    return {
      event,
      extraTime:
        status === 'STATUS_FINAL_AET' ? true : status === 'STATUS_FULL_TIME' ? false : null,
      neutral: game.neutralSite ?? null,
    };
  });
}

// Aliases must be explicitly reviewed. Unknown opponents retain their provider IDs.
export function calendarWindow(
  entries: CalendarEntry[],
  teamId: string,
  aliases: ReadonlyMap<string, string>,
  competitions: string[],
  from: string,
  asOf: string,
  verified: ReadonlySet<string> = new Set(),
) {
  if (parseAsOf(from) >= parseAsOf(asOf) || !competitions.length)
    throw new Error('Invalid calendar window');
  const selected = entries.filter((r) => competitions.includes(r.event.competitionId));
  const latest = eventsAsOf(
    selected.map((r) => r.event),
    asOf,
  );
  const linked = [...aliases.values()].includes(teamId);
  const seen = new Map<string, CalendarEntry>();
  let uncertain = false;
  for (const entry of selected) {
    const e = entry.event;
    const key = eventKey(e);
    if (e.knownAt > asOf || latest.get(key)?.revision !== e.revision) continue;
    if (e.status === 'cancelled' || e.status === 'postponed') continue;
    if (e.kickoffUtc && (e.kickoffUtc < from || e.kickoffUtc >= asOf)) continue;
    const home = aliases.get(e.homeId),
      away = aliases.get(e.awayId);
    if (home === teamId && away === teamId) throw new Error('Ambiguous club mapping');
    if (home !== teamId && away !== teamId) continue;
    if (!e.kickoffUtc || e.status !== 'finished') {
      uncertain = true;
      continue;
    }
    const old = seen.get(key);
    if (old && (old.extraTime !== entry.extraTime || old.neutral !== entry.neutral))
      throw new Error('Conflicting calendar metadata');
    seen.set(key, entry);
  }
  // A caller can attest a complete provider crosswalk and schedule for this exact window only.
  const missing = competitions.filter(
    (c) => !verified.has(JSON.stringify([teamId, c, from, asOf])),
  );
  const coverage: Coverage = !linked
    ? 'unknown'
    : uncertain || missing.length
      ? 'partial'
      : 'complete';
  return {
    coverage,
    missing,
    uncertain,
    played: [...seen.values()].sort(
      (a, b) =>
        a.event.kickoffUtc!.localeCompare(b.event.kickoffUtc!) ||
        a.event.eventId.localeCompare(b.event.eventId),
    ),
  };
}
