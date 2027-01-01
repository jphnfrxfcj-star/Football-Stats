import type { Repository } from './repositories/supabase';

/**
 * Preparing everything every five minutes around the clock used up the database traffic,
 * while the app is open for a small part of the day. A visit leaves this mark; without it
 * the background task slows down.
 */
const key = 'activity:visit:v1';
/** The mark stays two days; its age tells whether someone is here now or was here lately. */
const MARK_SECONDS = 48 * 3600;
const ACTIVE_MS = 30 * 60000;
let marked = 0;

/** At most one small write per five minutes and server; never an error for the visitor. */
export async function markVisit(repo: Pick<Repository, 'cache'>, now = Date.now()) {
  if (now - marked < 300000) return;
  marked = now;
  await repo.cache(key, 1, MARK_SECONDS).catch(() => {
    marked = 0;
  });
}

export type Pace = {
  run: boolean;
  /** Someone used the app in the last half hour: keep everything ready, as always. */
  active: boolean;
  /** Also renew the separate prices of every match. */
  details: boolean;
};
const SLOT = 300000;
/**
 * The task starts every five minutes. Without visitors it works every half hour from 7 to 24,
 * and after two days without any visit only every three hours.
 */
export async function prewarmPace(
  repo: Pick<Repository, 'cacheReadyThrough'>,
  now = Date.now(),
): Promise<Pace> {
  // When in doubt, prepare: an unreadable mark must not make the app slow.
  const active = await repo
    .cacheReadyThrough([key], now + MARK_SECONDS * 1000 - ACTIVE_MS)
    .catch(() => true);
  if (active) return { run: true, active, details: true };
  const slot = Math.floor(now / SLOT);
  const hour = Number(
    new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Europe/Brussels',
      hour: '2-digit',
      hourCycle: 'h23',
    }).format(now),
  );
  const due = slot % 6 === 0 && hour >= 7;
  if (!due) return { run: false, active, details: false };
  const lately = await repo.cacheReadyThrough([key], now).catch(() => true);
  const run = lately || slot % 36 === 0;
  // Every two hours, so the copy that stands in for a refusing feed (six hours) stays recent.
  // After two days without a visit every six hours is enough.
  return { run, active, details: slot % (lately ? 24 : 72) === 0 };
}

/** Until the next quiet run, with room for a late start. */
const QUIET_SECONDS = 1900;
/** How long a prepared day stays valid: longer only while no score or status can change. */
export function programTtl(
  fixtures: { kickoff: string; status: string }[],
  active: boolean,
  now = Date.now(),
) {
  const moving = fixtures.some(
    (f) =>
      !['finished', 'postponed', 'cancelled'].includes(f.status) &&
      Date.parse(f.kickoff) <= now + QUIET_SECONDS * 1000,
  );
  return active || moving ? 300 : QUIET_SECONDS;
}
export const previewSeconds = (active: boolean) => (active ? 900 : QUIET_SECONDS);
