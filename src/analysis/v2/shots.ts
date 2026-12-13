import type { TeamMetrics } from '../../domain/models';
import type { Match } from './elo';

type ShotStatistics = Partial<Pick<TeamMetrics, 'shots' | 'shotsOnTarget' | 'redCards'>>;

export type ShotsMatch = Pick<
  Match,
  'id' | 'home' | 'away' | 'status' | 'homeGoals' | 'awayGoals'
> &
  ({ date: string } | { kickoff: string }) & {
    statistics?: { home: ShotStatistics; away: ShotStatistics } | null;
  };

const windowSize = 10;
const minimumKnown = 7;

const matchTime = (match: ShotsMatch) => Date.parse('date' in match ? match.date : match.kickoff);
const complete = (match: ShotsMatch) =>
  match.status === 'finished' && match.homeGoals !== null && match.awayGoals !== null;
const known = (value: number | null | undefined): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0;

export function hasRedCard(match: ShotsMatch): boolean | null {
  const home = match.statistics?.home.redCards;
  const away = match.statistics?.away.redCards;
  if ((known(home) && home > 0) || (known(away) && away > 0)) return true;
  return known(home) && known(away) ? false : null;
}

function summarize(recent: readonly ShotsMatch[], teamId: string, excludeRedCards: boolean) {
  const included = excludeRedCards ? recent.filter((match) => hasRedCard(match) !== true) : recent;
  function metric(key: 'shots' | 'shotsOnTarget', against = false) {
    const values = included
      .map((match) => {
        const isHome = match.home.id === teamId;
        return match.statistics?.[isHome !== against ? 'home' : 'away'][key];
      })
      .filter(known);
    const n = values.length;
    return {
      mean: n >= minimumKnown ? values.reduce((sum, value) => sum + value, 0) / n : null,
      n,
      coverage: n / windowSize,
    };
  }
  return {
    n: recent.length,
    shotsOnTargetFor: metric('shotsOnTarget'),
    shotsOnTargetAgainst: metric('shotsOnTarget', true),
    shotsFor: metric('shots'),
    shotsAgainst: metric('shots', true),
  };
}

/** Use the full normalized history before statistics are stripped by packMarketHistory. */
export function teamShots(
  history: readonly ShotsMatch[],
  teamId: string,
  before: string,
  excludeRedCards = false,
) {
  const millisecondsPerDay = 86_400_000;
  const cutoff = Math.floor(Date.parse(before) / millisecondsPerDay) * millisecondsPerDay;
  const recent = [
    ...new Map(
      history
        .filter(
          (match) =>
            complete(match) &&
            matchTime(match) < cutoff &&
            (match.home.id === teamId || match.away.id === teamId),
        )
        .map((match) => [match.id, match]),
    ).values(),
  ]
    .sort((a, b) => matchTime(b) - matchTime(a) || b.id.localeCompare(a.id))
    .slice(0, windowSize);
  return summarize(recent, teamId, excludeRedCards);
}

export function leagueShots(days: Iterable<ShotsMatch[]>, excludeRedCards = false) {
  const histories = new Map<string, ShotsMatch[]>();
  const snapshots = new Map<
    string,
    { home: ReturnType<typeof teamShots>; away: ReturnType<typeof teamShots> }
  >();
  const recorded = new Set<string>();
  for (const day of days) {
    for (const match of day) {
      snapshots.set(match.id, {
        home: summarize(histories.get(match.home.id) ?? [], match.home.id, excludeRedCards),
        away: summarize(histories.get(match.away.id) ?? [], match.away.id, excludeRedCards),
      });
    }
    for (const match of day) {
      if (!complete(match) || recorded.has(match.id)) continue;
      recorded.add(match.id);
      for (const { id } of [match.home, match.away]) {
        const recent = histories.get(id) ?? [];
        recent.unshift(match);
        if (recent.length > windowSize) recent.pop();
        histories.set(id, recent);
      }
    }
  }
  return snapshots;
}
