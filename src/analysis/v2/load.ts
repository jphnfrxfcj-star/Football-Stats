import type { Coverage } from './types';

export interface LoadEvent {
  id: string;
  kickoffUtc: string | null;
  endUtc?: string | null;
  away: boolean | null;
  european: boolean;
  extraTime: boolean | null;
  status: 'finished' | 'scheduled' | 'live' | 'cancelled' | 'postponed';
}

const hour = 3600000;
const day = 24 * hour;

// Callers supply one revision per event, restricted to what was known at asOf.
export function teamLoad(
  events: LoadEvent[],
  asOf: string,
  target: string,
  coverage: Coverage,
  planningKnown = false,
) {
  const now = Date.parse(asOf),
    kickoff = Date.parse(target);
  if (!Number.isFinite(now) || !Number.isFinite(kickoff) || now > kickoff)
    throw new Error('Invalid load window');
  const active = events.filter((e) => e.status !== 'cancelled' && e.status !== 'postponed');
  const valid =
    coverage === 'complete' &&
    active.every((e) => e.kickoffUtc && Number.isFinite(Date.parse(e.kickoffUtc)));
  const timed = active.map((e) => ({ ...e, time: Date.parse(e.kickoffUtc ?? '') }));
  const past = timed
    .filter((e) => e.time >= now - 28 * day && e.time < now)
    .sort((a, b) => b.time - a.time);
  const complete =
    valid &&
    past.every(
      (e) =>
        e.status === 'finished' &&
        (!e.endUtc || (Date.parse(e.endUtc) >= e.time && Date.parse(e.endUtc) <= now)),
    );
  const intervening = timed.some((e) => e.time >= now && e.time < kickoff);
  const last = complete && !intervening ? past[0] : undefined;
  const end = last?.endUtc ? Date.parse(last.endUtc) : null;
  const count = (days: number) =>
    complete ? past.filter((e) => e.time >= now - days * day).length : null;
  const europe = past.filter((e) => e.european && e.time >= kickoff - 96 * hour);
  let awayRun: number | null = complete ? 0 : null;
  if (complete) {
    for (const match of past) {
      if (match.away === false) break;
      if (match.away === null) {
        awayRun = null;
        break;
      }
      awayRun = (awayRun ?? 0) + 1;
    }
  }
  return {
    kickoffGapHours: last ? (kickoff - last.time) / hour : null,
    restHours: last && end !== null && end >= last.time ? (kickoff - end) / hour : null,
    games7: count(7),
    games14: count(14),
    games28: count(28),
    europeanAway96:
      !complete || intervening
        ? null
        : europe.some((e) => e.away === true)
          ? 1
          : europe.some((e) => e.away === null)
            ? null
            : 0,
    lastExtraTime: last?.extraTime == null ? null : Number(last.extraTime),
    consecutiveAway28: awayRun,
    upcomingEurope96:
      planningKnown && valid
        ? Number(
            timed.some(
              (e) =>
                e.european &&
                e.status === 'scheduled' &&
                e.time > kickoff &&
                e.time <= kickoff + 96 * hour,
            ),
          )
        : null,
  };
}

type Load = ReturnType<typeof teamLoad>;
export function loadDifference(home: Load, away: Load) {
  const difference = {} as Load;
  for (const key of Object.keys(home) as (keyof Load)[]) {
    const h = home[key],
      a = away[key];
    difference[key] = h === null || a === null ? null : h - a;
  }
  return difference;
}
