import { z } from 'zod';
import type { ChampionsMatch } from '../../src/domain/champions';
import { downloadOrg } from './football-data-org';

const team = z.object({
  id: z.number().int().positive().nullable(),
  name: z.string().trim().min(1).nullable(),
});
const goals = z.number().int().nonnegative().nullable();
const pair = z
  .union([
    z.object({ home: goals, away: goals }),
    z
      .object({ homeTeam: goals, awayTeam: goals })
      .transform(({ homeTeam, awayTeam }) => ({ home: homeTeam, away: awayTeam })),
  ])
  .nullish();
const match = z.object({
  homeTeam: team,
  awayTeam: team,
  status: z.enum([
    'TIMED',
    'SCHEDULED',
    'IN_PLAY',
    'PAUSED',
    'FINISHED',
    'POSTPONED',
    'SUSPENDED',
    'CANCELLED',
    'AWARDED',
  ]),
  matchday: z.number().int().nullish(),
  score: z.object({
    duration: z.enum(['REGULAR', 'EXTRA_TIME', 'PENALTY_SHOOTOUT']).nullish(),
    fullTime: pair,
    regularTime: pair,
    extraTime: pair,
    penalties: pair,
  }),
});
const feed = z.object({
  resultSet: z.object({ count: z.number().int() }).optional(),
  matches: z.array(
    z
      .object({
        id: z.number().int().positive(),
        competition: z.object({ code: z.literal('CL') }),
        season: z.object({ startDate: z.string() }),
        utcDate: z.string().datetime({ offset: true }),
        stage: z.string(),
      })
      .passthrough(),
  ),
});

const phaseNames = new Map([
  ['GROUP_STAGE', 'league-phase'],
  ['REGULAR_SEASON', 'league-phase'],
  ['LEAGUE_STAGE', 'league-phase'],
  ['LEAGUE_PHASE', 'league-phase'],
  ['PLAYOFFS', 'knockout-round-playoffs'],
  ['LAST_32', 'knockout-round-playoffs'],
  ['KNOCKOUT_PHASE_PLAY_OFFS', 'knockout-round-playoffs'],
  ['PLAYOFF_ROUND_1', 'knockout-round-playoffs'],
  ['PLAYOFF_ROUND_2', 'knockout-round-playoffs'],
  ['LAST_16', 'round-of-16'],
  ['QUARTER_FINALS', 'quarterfinals'],
  ['SEMI_FINALS', 'semifinals'],
  ['FINAL', 'final'],
]);
const statusNames: Record<z.infer<typeof match>['status'], ChampionsMatch['status']> = {
  TIMED: 'scheduled',
  SCHEDULED: 'scheduled',
  PAUSED: 'live',
  IN_PLAY: 'live',
  FINISHED: 'finished',
  AWARDED: 'finished',
  POSTPONED: 'postponed',
  SUSPENDED: 'postponed',
  CANCELLED: 'cancelled',
};
const brussels = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/Brussels',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

function result(p: z.infer<typeof pair>): ChampionsMatch['score'] {
  return p?.home != null && p.away != null ? [p.home, p.away] : null;
}

// v4 fullTime includes shootout goals. extraTime counts only goals in extra time.
// https://docs.football-data.org/general/v4/overtime.html
function scores(
  m: z.infer<typeof match>,
): Pick<ChampionsMatch, 'score' | 'extraTime' | 'penalties'> {
  if (m.status !== 'FINISHED' && m.status !== 'AWARDED')
    return { score: null, extraTime: null, penalties: null };
  const s = m.score;
  if (s.duration === 'REGULAR' || m.status === 'AWARDED')
    return { score: result(s.fullTime), extraTime: null, penalties: null };
  const score = result(s.regularTime);
  const added = result(s.extraTime);
  return {
    score,
    extraTime:
      score && added
        ? [score[0] + added[0], score[1] + added[1]]
        : s.duration === 'EXTRA_TIME'
          ? result(s.fullTime)
          : null,
    penalties: s.duration === 'PENALTY_SHOOTOUT' ? result(s.penalties) : null,
  };
}

export function normalizeChampions(raw: unknown, season: number): ChampionsMatch[] {
  const { matches, resultSet } = feed.parse(raw);
  if (resultSet && resultSet.count !== matches.length) throw new Error('Incomplete CL feed');
  const ids = new Set<number>();
  const rows: ChampionsMatch[] = [];
  for (const entry of matches) {
    if (!entry.season.startDate.startsWith(season + '-') || ids.has(entry.id))
      throw new Error('Invalid CL season or duplicate ID');
    ids.add(entry.id);
    const date = brussels.format(new Date(entry.utcDate));
    // Summer play-offs share a stage name with the February knockout play-offs.
    if (
      entry.stage.startsWith('QUALIFICATION') ||
      entry.stage === 'PRELIMINARY_ROUND' ||
      (entry.stage.startsWith('PLAYOFF') && date < season + '-09-01')
    )
      continue;
    const phase = phaseNames.get(entry.stage);
    if (!phase || date < season + '-07-01' || date >= season + 1 + '-07-01')
      throw new Error('Invalid CL stage or date');
    const m = match.parse(entry);
    const { homeTeam: h, awayTeam: a } = m;
    if (!h.id || !a.id || !h.name || !a.name) {
      if (phase !== 'league-phase' && statusNames[m.status] === 'scheduled') continue;
      throw new Error('Missing CL team');
    }
    if (h.id === a.id) throw new Error('Invalid CL pairing');
    rows.push({
      id: String(entry.id),
      home: h.name,
      away: a.name,
      homeId: String(h.id),
      awayId: String(a.id),
      date,
      kickoff: ['SCHEDULED', 'POSTPONED', 'CANCELLED'].includes(m.status)
        ? null
        : new Date(entry.utcDate).toISOString(),
      phase,
      leg:
        phase !== 'league-phase' && phase !== 'final' && (m.matchday === 1 || m.matchday === 2)
          ? m.matchday
          : null,
      status: statusNames[m.status],
      ...scores(m),
    });
  }
  // 36 clubs each play eight matches in the league phase since 2024/25.
  const appearances = new Map<string, number>();
  for (const row of rows)
    if (row.phase === 'league-phase') {
      for (const id of [row.homeId, row.awayId])
        appearances.set(id, (appearances.get(id) ?? 0) + 1);
    }
  if (appearances.size !== 36 || [...appearances.values()].some((n) => n !== 8))
    throw new Error('Incomplete CL league phase');
  return rows.sort(
    (a, b) =>
      a.date.localeCompare(b.date) ||
      (a.kickoff ?? '~').localeCompare(b.kickoff ?? '~') ||
      a.id.localeCompare(b.id),
  );
}

export async function fetchChampions(season: number, key: string): Promise<ChampionsMatch[]> {
  const doc = await downloadOrg(
    `https://api.football-data.org/v4/competitions/CL/matches?season=${season}`,
    key,
  );
  return normalizeChampions(JSON.parse(doc.text), season);
}
