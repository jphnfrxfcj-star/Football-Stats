import { z } from 'zod';
import { canonicalClubName } from '../../src/domain/club-names';
import type { Fixture } from '../../src/domain/models';
import type { Division } from '../../src/domain/competitions';
import { baseFixture } from './free-football';

const scoreboard = z.object({
  events: z.array(
    z.object({
      competitions: z.array(
        z.object({
          date: z.string(),
          status: z.object({ type: z.object({ name: z.string() }) }),
          competitors: z.array(
            z.object({
              homeAway: z.enum(['home', 'away']),
              team: z.object({ displayName: z.string() }),
            }),
          ),
        }),
      ),
    }),
  ),
});

/** How far ahead the ESPN schedule is read when no day is requested. */
export const ESPN_SCHEDULE_DAYS = 14;
/** Requested days are read up to this far ahead. */
export const ESPN_SCHEDULE_MAX_DAYS = 21;
/**
 * Recent days stay covered: a played match leaves the upcoming CSV before the results
 * CSV lists it. ESPN's final score is then applied by the result check.
 */
export const ESPN_SCHEDULE_PAST_DAYS = 7;
/** Moved, cancelled or abandoned matches are never added from ESPN. */
const SKIPPED = new Set([
  'STATUS_POSTPONED',
  'STATUS_CANCELED',
  'STATUS_ABANDONED',
  'STATUS_SUSPENDED',
  'STATUS_FORFEIT',
]);

const brusselsDay = (instant: number) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Brussels' }).format(new Date(instant));

/** Days to read: requested future days, or the next two weeks for a full-season call. */
export function espnScheduleDates(date?: string | readonly string[], now = Date.now()) {
  const first = brusselsDay(now - ESPN_SCHEDULE_PAST_DAYS * 86400000);
  const last = brusselsDay(now + ESPN_SCHEDULE_MAX_DAYS * 86400000);
  if (date) {
    const days = typeof date === 'string' ? [date] : [...date];
    return [...new Set(days)].filter((d) => d >= first && d <= last).sort();
  }
  return Array.from({ length: ESPN_SCHEDULE_PAST_DAYS + ESPN_SCHEDULE_DAYS }, (_, i) =>
    brusselsDay(now + (i - ESPN_SCHEDULE_PAST_DAYS) * 86400000),
  );
}

/**
 * Matches from an ESPN scoreboard day, as scheduled fixtures with the same ids as the
 * Football-Data rows (scores come from the separate result check). Only reviewed club
 * names count: an unknown name is skipped, never guessed. Postponed or cancelled events
 * are left out.
 */
export function scheduleFromScoreboard(
  raw: unknown,
  url: string,
  fetchedAt: string,
  year: number,
  division: Division,
): Fixture[] {
  const rows: Fixture[] = [];
  for (const event of scoreboard.parse(raw).events) {
    const game = event.competitions[0];
    if (!game || SKIPPED.has(game.status.type.name)) continue;
    const kickoff = Date.parse(game.date);
    const home = game.competitors.find((t) => t.homeAway === 'home');
    const away = game.competitors.find((t) => t.homeAway === 'away');
    const homeName = home && canonicalClubName(home.team.displayName);
    const awayName = away && canonicalClubName(away.team.displayName);
    if (!Number.isFinite(kickoff) || !homeName || !awayName) {
      if (home && away)
        console.warn('ESPN schedule: club not mapped', {
          home: home.team.displayName,
          away: away.team.displayName,
        });
      continue;
    }
    const day = brusselsDay(kickoff);
    const f = baseFixture(
      year,
      homeName,
      awayName,
      day,
      undefined,
      { name: 'espn-scoreboard', url, fetchedAt },
      division,
    );
    rows.push({ ...f, kickoff: new Date(kickoff).toISOString(), kickoffKnown: true });
  }
  return rows;
}
