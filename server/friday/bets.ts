import { canonicalClubName } from '../../src/domain/club-names';
import { won, type Bet, type SettledLeg } from '../../src/domain/bets';
import type { DailyRecord } from './daily';
import type { Match } from './model';
import { closingChances } from './run';

const day = 86400000;
/** Football-Data has no closing price for Over 1.5; the last stored daily price stands in. */
export function dailyChance(leg: SettledLeg, records: (DailyRecord | null)[]) {
  const last = records
    .filter((r): r is DailyRecord => !!r && r.recordedAt < leg.kickoff)
    .sort((a, b) => b.recordedAt.localeCompare(a.recordedAt))
    .flatMap((r) => r.rows)
    .find(
      (e) =>
        e.league === leg.league &&
        canonicalClubName(e.home) === leg.home &&
        canonicalClubName(e.away) === leg.away &&
        Math.abs(Date.parse(e.kickoff) - Date.parse(leg.kickoff)) < day,
    );
  const over = last?.prices['>1.5'],
    under = last?.prices['<1.5'];
  return over && under ? 1 / over / (1 / over + 1 / under) : undefined;
}

/** Adds results and closing chances to finished legs. Returns whether anything changed. */
export async function settleBets(
  bets: Bet[],
  now: number,
  season: (leagues: string[]) => Promise<Match[]>,
  daily: (day: string) => Promise<DailyRecord | null>,
): Promise<boolean> {
  const open = bets
    .flatMap((b) => b.legs)
    .filter((l) => l.hit === undefined && Date.parse(l.kickoff) < now - 2 * 3600000);
  if (!open.length) return false;
  const matches = await season([...new Set(open.map((l) => l.league))]);
  let changed = false;
  for (const leg of open) {
    const found = matches.filter(
      (m) =>
        m.goals &&
        m.league === leg.league &&
        canonicalClubName(m.home) === leg.home &&
        canonicalClubName(m.away) === leg.away &&
        Math.abs(Date.parse(m.date) - Date.parse(leg.kickoff)) < 2 * day,
    );
    if (found.length !== 1) continue;
    leg.hit = won(leg.side, found[0].goals!);
    const close =
      leg.side === '>1.5'
        ? dailyChance(
            leg,
            await Promise.all(
              [0, 1].map((n) =>
                daily(new Date(Date.parse(leg.kickoff) - n * day).toISOString().slice(0, 10)),
              ),
            ),
          )
        : closingChances(found[0])[leg.side];
    if (close !== undefined) leg.close = close;
    changed = true;
  }
  return changed;
}
