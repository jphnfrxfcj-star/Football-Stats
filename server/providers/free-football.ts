import { fillKickoffs, type OrgSeasonReader } from './football-data-org';
import {
  additionalClubs,
  competitions,
  competitionLeague,
  espnCalendars,
  type Division,
} from '../../src/domain/competitions';
export type { Division } from '../../src/domain/competitions';
import { applyResults } from './espn-results';
import { espnScheduleDates, scheduleFromScoreboard } from './espn-schedule';
import { spanishClubs } from '../../src/domain/spanish-clubs';
import { clubLogo } from '../../src/domain/club-assets';
import { parse } from 'csv-parse/sync';
import { z } from 'zod';
import {
  before,
  emptyMetrics,
  type Fixture,
  type MatchData,
  type League,
  type Metric,
  type Team,
  type SourceStamp,
} from '../../src/domain/models';
import { ServiceError } from '../errors';
import type { FootballDataProvider } from './provider';

export const FREE_PROVIDER = 'free-football';
export const CSV_PROVIDER = 'football-data-co-uk';
export interface SourceDocument {
  text: string;
  fetchedAt: string;
}
export type SourceReader = (url: string, ttl: number) => Promise<SourceDocument>;
const aliases: Record<string, string[]> = {
  ...spanishClubs,
  ...additionalClubs,
  Arsenal: ['Arsenal FC'],
  'Aston Villa': ['Aston Villa FC'],
  Bournemouth: ['AFC Bournemouth'],
  Brentford: ['Brentford FC'],
  Brighton: ['Brighton & Hove Albion FC'],
  Burnley: ['Burnley FC'],
  Chelsea: ['Chelsea FC'],
  Coventry: ['Coventry City FC'],
  'Crystal Palace': ['Crystal Palace FC'],
  Everton: ['Everton FC'],
  Fulham: ['Fulham FC'],
  Hull: ['Hull City AFC'],
  Ipswich: ['Ipswich Town FC'],
  Leeds: ['Leeds United FC'],
  Leicester: ['Leicester City FC'],
  Liverpool: ['Liverpool FC'],
  Luton: ['Luton Town FC'],
  'Manchester City': ['Man City', 'Manchester City FC'],
  'Manchester United': ['Man United', 'Manchester United FC'],
  Newcastle: ['Newcastle United FC'],
  'Nottingham Forest': ["Nott'm Forest", 'Nottingham Forest FC'],
  'Sheffield United': ['Sheffield United FC'],
  Southampton: ['Southampton FC'],
  Sunderland: ['Sunderland AFC'],
  Tottenham: ['Tottenham Hotspur FC'],
  Watford: ['Watford FC'],
  'West Brom': ['West Bromwich Albion FC'],
  'West Ham': ['West Ham United FC'],
  Wolves: ['Wolverhampton Wanderers FC'],
  Norwich: ['Norwich City FC'],
};
// Five seasons of eight leagues ask for a name more than twenty thousand times.
const canonicalNames = new Map<string, string>();
for (const [canonical, others] of Object.entries(aliases))
  for (const name of [canonical, ...others])
    if (!canonicalNames.has(name)) canonicalNames.set(name, canonical);
export function freeTeam(name: string): Team {
  const canonical = canonicalNames.get(name);
  if (!canonical)
    throw new ServiceError(
      'SOURCE_TEAM_UNKNOWN',
      'Een teamnaam in de gratis bron is nog niet gekoppeld. De import is gestopt om dubbele teams te voorkomen.',
    );
  const slug = canonical.toLowerCase().replaceAll(' ', '-');
  return {
    id: `free-team-${slug}`,
    name: canonical,
    shortName: canonical.replaceAll(' ', '').slice(0, 3).toUpperCase(),
    logo: clubLogo(canonical),
    color: '#65766c',
    refs: [{ provider: FREE_PROVIDER, externalId: slug }],
  };
}
export const freeLeague: League = {
  id: 'free-league-e0',
  name: 'Premier League',
  country: 'Engeland',
  logo: null,
  refs: [{ provider: FREE_PROVIDER, externalId: 'E0' }],
};
export const spanishLeague: League = {
  id: 'free-league-sp1',
  name: 'La Liga',
  country: 'Spanje',
  logo: null,
  refs: [{ provider: FREE_PROVIDER, externalId: 'SP1' }],
};

export function fixtureKey(
  year: number,
  home: Team,
  away: Team,
  division?: Division,
  date?: string,
) {
  const pair = `${year}-${home.refs[0].externalId}-vs-${away.refs[0].externalId}`;
  // Belgian seasons with play-offs can contain the same pairing twice.
  return division === 'B1' && year < 2026 && date ? `${pair}-${date}` : pair;
}
const isoDay = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((d) => !Number.isNaN(Date.parse(d)) && new Date(d).toISOString().slice(0, 10) === d);
// Creating an Intl formatter is expensive; one per time zone with fixed options is reused.
// The offset is still derived per date from formatToParts, so summer/winter time stays exact.
const zoneFormatters = new Map<string, Intl.DateTimeFormat>();
function zoneFormatter(timeZone: string) {
  let formatter = zoneFormatters.get(timeZone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-GB', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    });
    zoneFormatters.set(timeZone, formatter);
  }
  return formatter;
}
// Many matches share a day and an hour, and the same seasons are read again and again.
const kickoffs = new Map<string, string>();
/** Both feeds publish English fixtures in UK local time. Date-only fixtures retain unknown time. */
export function londonKickoff(
  date: string,
  time?: string,
  timeZone = 'Europe/London',
): { kickoff: string; kickoffKnown: boolean } {
  const moment = `${timeZone} ${date} ${time}`;
  const known = kickoffs.get(moment);
  if (known) return { kickoff: known, kickoffKnown: true };
  isoDay.parse(date);
  if (!time?.trim()) return { kickoff: `${date}T00:00:00.000Z`, kickoffKnown: false };
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time))
    throw new ServiceError('SOURCE_FORMAT_CHANGED', 'Een bron bevat een ongeldige aftraptijd.');
  const desired = Date.parse(`${date}T${time}:00Z`);
  const formatter = zoneFormatter(timeZone);
  let guess = desired;
  for (let i = 0; i < 2; i++) {
    const p = Object.fromEntries(
      formatter.formatToParts(new Date(guess)).map((p) => [p.type, p.value]),
    );
    const represented = Date.parse(
      `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:${p.second}Z`,
    );
    guess += desired - represented;
  }
  const kickoff = new Date(guess).toISOString();
  if (kickoffs.size >= 20000) kickoffs.clear();
  kickoffs.set(moment, kickoff);
  return { kickoff, kickoffKnown: true };
}
export function baseFixture(
  year: number,
  homeName: string,
  awayName: string,
  date: string,
  time: string | undefined,
  stamp: SourceStamp,
  division: Division = 'E0',
): Fixture {
  const home = freeTeam(homeName),
    away = freeTeam(awayName),
    key = fixtureKey(year, home, away, division, date);
  return {
    id: `free-fixture-${key}`,
    refs: [
      { provider: FREE_PROVIDER, externalId: key },
      { provider: stamp.name, externalId: key },
    ],
    league: competitionLeague(division),
    home,
    away,
    sourceDate: date,
    ...londonKickoff(
      date,
      time,
      stamp.name === 'openfootball' ? competitions[division].timezone : 'Europe/London',
    ),
    venue: null,
    status: 'scheduled',
    homeGoals: null,
    awayGoals: null,
    halfHomeGoals: null,
    halfAwayGoals: null,
    statistics: null,
    provenance: { sources: [stamp], fields: { kickoff: stamp.name }, conflicts: [] },
  };
}
/** A round needs at least this many matches before one shared slot counts as a placeholder. */
export const PLACEHOLDER_MIN_ROUND_SIZE = 3;
const resultPair = z.tuple([z.number().int().nonnegative(), z.number().int().nonnegative()]);
const scheduleSchema = z.object({
  matches: z.array(
    z.object({
      round: z.string().optional(),
      date: isoDay,
      time: z.string().optional(),
      team1: z.string(),
      team2: z.string(),
      score: z
        .union([
          z.object({ ft: resultPair.optional(), ht: resultPair.optional() }),
          resultPair.transform((ft) => ({ ft, ht: undefined })),
        ])
        .optional(),
    }),
  ),
});
export function normalizeSchedule(
  document: SourceDocument,
  year: number,
  url: string,
  division: Division = 'E0',
): Fixture[] {
  let raw: z.infer<typeof scheduleSchema>;
  try {
    raw = scheduleSchema.parse(JSON.parse(document.text));
  } catch {
    throw new ServiceError(
      'SOURCE_FORMAT_CHANGED',
      'Het OpenFootball-bestand heeft een onbekend formaat.',
    );
  }
  // OpenFootball often publishes one shared date and time for a whole round before the
  // league confirms the real kickoffs. Such a round-wide slot is a placeholder, not a kickoff.
  const slots = new Map<string, Set<string>>();
  const sizes = new Map<string, number>();
  for (const m of raw.matches) {
    if (!m.round) continue;
    slots.set(m.round, (slots.get(m.round) ?? new Set()).add(`${m.date} ${m.time?.trim() ?? ''}`));
    sizes.set(m.round, (sizes.get(m.round) ?? 0) + 1);
  }
  const placeholder = (m: (typeof raw.matches)[number]) =>
    !!m.round &&
    !!m.time?.trim() &&
    !m.score?.ft &&
    slots.get(m.round)!.size === 1 &&
    sizes.get(m.round)! >= PLACEHOLDER_MIN_ROUND_SIZE;
  return raw.matches.map((m) => {
    const isPlaceholder = placeholder(m);
    const f = baseFixture(
      year,
      m.team1,
      m.team2,
      m.date,
      isPlaceholder ? undefined : m.time,
      {
        name: 'openfootball',
        url,
        fetchedAt: document.fetchedAt,
      },
      division,
    );
    if (m.score?.ft) {
      [f.homeGoals, f.awayGoals] = m.score.ft;
      f.status = 'finished';
      f.provenance!.fields.score = 'openfootball';
    }
    if (m.score?.ht) {
      [f.halfHomeGoals, f.halfAwayGoals] = m.score.ht;
      f.provenance!.fields.halfTime = 'openfootball';
    }
    if (isPlaceholder)
      f.provenance!.conflicts.push(
        'OpenFootball geeft één plaatshoudertijd voor de hele speeldag; de aftrap is onbekend tot een tweede bron die bevestigt.',
      );
    return f;
  });
}
function csvNumber(value: string | undefined): number | null {
  if (value === undefined || value.trim() === '') return null;
  if (!/^\d+$/.test(value.trim()))
    throw new ServiceError(
      'SOURCE_FORMAT_CHANGED',
      'Een CSV-statistiek bevat een ongeldige waarde.',
    );
  return Number(value);
}
export function normalizeCsv(
  document: SourceDocument,
  year: number,
  url: string,
  upcoming = false,
  division: Division = 'E0',
): Fixture[] {
  let rows: Record<string, string>[];
  let columns: string[] = [];
  try {
    rows = parse(document.text, {
      columns: (headers: string[]) => {
        columns = headers;
        return headers;
      },
      bom: true,
      skip_empty_lines: true,
      trim: true,
    });
  } catch {
    throw new ServiceError('SOURCE_FORMAT_CHANGED', 'Het CSV-bestand heeft een onbekend formaat.');
  }
  if (
    !['Div', 'Date', 'HomeTeam', 'AwayTeam', ...(upcoming ? [] : ['FTHG', 'FTAG'])].every((k) =>
      columns.includes(k),
    )
  )
    throw new ServiceError(
      'SOURCE_FORMAT_CHANGED',
      'Vereiste kolommen ontbreken in het CSV-bestand.',
    );
  const output: Fixture[] = [];
  for (const r of rows) {
    if (r.Div !== division) continue;
    const date = r.Date.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
    if (!date)
      throw new ServiceError('SOURCE_FORMAT_CHANGED', 'Een CSV-wedstrijddatum is ongeldig.');
    const day = `${date[3]}-${date[2]}-${date[1]}`;
    // The rolling fixtures CSV includes whatever season is current; never attach it to another season.
    if (upcoming && Number(date[3]) - (Number(date[2]) < 7 ? 1 : 0) !== year) continue;
    const f = baseFixture(
      year,
      r.HomeTeam,
      r.AwayTeam,
      day,
      r.Time,
      {
        name: CSV_PROVIDER,
        url,
        fetchedAt: document.fetchedAt,
      },
      division,
    );
    f.homeGoals = csvNumber(r.FTHG);
    f.awayGoals = csvNumber(r.FTAG);
    f.halfHomeGoals = csvNumber(r.HTHG);
    f.halfAwayGoals = csvNumber(r.HTAG);
    if (f.homeGoals !== null && f.awayGoals !== null) {
      f.status = 'finished';
      f.provenance!.fields.score = CSV_PROVIDER;
    }
    if (f.halfHomeGoals !== null && f.halfAwayGoals !== null)
      f.provenance!.fields.halfTime = CSV_PROVIDER;
    if (!upcoming) {
      const metrics: {
        home: ReturnType<typeof emptyMetrics>;
        away: ReturnType<typeof emptyMetrics>;
      } = { home: emptyMetrics(), away: emptyMetrics() };
      const columns: Partial<Record<Metric, string>> = {
        shots: 'S',
        shotsOnTarget: 'ST',
        corners: 'C',
        fouls: 'F',
        yellowCards: 'Y',
        redCards: 'R',
      };
      for (const [metric, column] of Object.entries(columns))
        for (const [side, prefix] of [
          ['home', 'H'],
          ['away', 'A'],
        ] as const)
          metrics[side][metric as Metric] = csvNumber(r[prefix + column]);
      if (
        Object.values(metrics.home).some((v) => v !== null) ||
        Object.values(metrics.away).some((v) => v !== null)
      ) {
        f.statistics = metrics;
        f.provenance!.fields.statistics = CSV_PROVIDER;
      }
    }
    output.push(f);
  }
  return output;
}
/** Match by season + ordered canonical teams, so reschedules never create a second match. */
export function mergeFixtures(
  schedule: Fixture[],
  results: Fixture[],
  upcoming: Fixture[],
): Fixture[] {
  const map = new Map<string, Fixture>();
  for (const list of [schedule, results, upcoming])
    for (const item of list) {
      const old = map.get(item.id);
      if (!old) {
        map.set(item.id, item);
        continue;
      }
      const conflicts = [...(old.provenance?.conflicts ?? [])];
      if (
        old.sourceDate !== item.sourceDate ||
        (old.kickoffKnown && item.kickoffKnown && old.kickoff !== item.kickoff)
      )
        conflicts.push('Bronnen verschillen over de aftrap; de CSV-datum krijgt voorrang.');
      if (
        old.status === 'finished' &&
        item.status === 'finished' &&
        (old.homeGoals !== item.homeGoals || old.awayGoals !== item.awayGoals)
      )
        conflicts.push(
          'Bronnen verschillen over de eindstand; Football-Data.co.uk krijgt voorrang.',
        );
      if (
        old.halfHomeGoals !== null &&
        item.halfHomeGoals !== null &&
        (old.halfHomeGoals !== item.halfHomeGoals || old.halfAwayGoals !== item.halfAwayGoals)
      )
        conflicts.push(
          'Bronnen verschillen over de ruststand; Football-Data.co.uk krijgt voorrang.',
        );
      // A fixture also present in the upcoming feed must not erase an already known result.
      let preferred = old.status === 'finished' && item.status !== 'finished' ? old : item;
      // A row without a time for the same date must not erase a kickoff that is already known.
      if (
        preferred === item &&
        item.kickoffKnown === false &&
        old.kickoffKnown !== false &&
        old.sourceDate === item.sourceDate
      ) {
        preferred = {
          ...item,
          kickoff: old.kickoff,
          kickoffKnown: old.kickoffKnown,
          provenance: item.provenance && {
            ...item.provenance,
            fields: { ...item.provenance.fields, kickoff: old.provenance?.fields.kickoff },
          },
        };
        conflicts.push('Een bron zonder aftraptijd; de eerder bekende aftrap blijft behouden.');
      }
      const score = item.status === 'finished' ? item : old;
      const halftime = item.halfHomeGoals !== null && item.halfAwayGoals !== null ? item : old;
      const statistics = item.statistics ? item : old;
      map.set(item.id, {
        ...preferred,
        status: score.status,
        homeGoals: score.homeGoals,
        awayGoals: score.awayGoals,
        halfHomeGoals: halftime.halfHomeGoals,
        halfAwayGoals: halftime.halfAwayGoals,
        statistics: statistics.statistics,
        refs: [...new Map([...old.refs, ...item.refs].map((r) => [r.provider, r])).values()],
        provenance: {
          sources: [
            ...new Map(
              [...(old.provenance?.sources ?? []), ...(item.provenance?.sources ?? [])].map((s) => [
                s.url,
                s,
              ]),
            ).values(),
          ],
          fields: {
            kickoff: preferred.provenance?.fields.kickoff,
            score: score.provenance?.fields.score,
            halfTime: halftime.provenance?.fields.halfTime,
            statistics: statistics.provenance?.fields.statistics,
          },
          conflicts: [...new Set(conflicts)],
        },
      });
    }
  return [...map.values()].sort((a, b) => a.kickoff.localeCompare(b.kickoff));
}

/**
 * Football-Data.co.uk asks automated users to download at most twice per week. Its files
 * are refreshed on Tuesday (midweek odds, by 13:00 UK) and Friday (weekend odds, by
 * 17:00 UK), so cache current files until the next slot after those updates.
 */
export const FOOTBALL_DATA_SLOTS = [
  { day: 2, hour: 14 },
  { day: 5, hour: 18 },
] as const;
export function footballDataTtl(now = Date.now()): number {
  const candidates = FOOTBALL_DATA_SLOTS.flatMap(({ day, hour }) => {
    const base = new Date(now);
    base.setUTCHours(hour, 0, 0, 0);
    base.setUTCDate(base.getUTCDate() + ((day - base.getUTCDay() + 7) % 7));
    return [base.getTime(), base.getTime() + 7 * 86400000];
  }).filter((t) => t > now);
  return Math.max(60, Math.ceil((Math.min(...candidates) - now) / 1000));
}
export function isFootballDataUrl(url: string) {
  return /^https:\/\/(www\.)?football-data\.co\.uk\//.test(url);
}
const downloading = { now: 0, waiting: [] as (() => void)[] };
/** At most eight downloads at a time, however many documents one calculation asks for. */
async function inTurn<T>(download: () => Promise<T>): Promise<T> {
  if (downloading.now < 8) downloading.now++;
  else await new Promise<void>((resolve) => downloading.waiting.push(resolve));
  try {
    return await download();
  } finally {
    const next = downloading.waiting.shift();
    if (next) next();
    else downloading.now--;
  }
}
export const downloadSource = (url: string): Promise<SourceDocument> =>
  inTurn(() => downloadNow(url));
async function downloadNow(url: string): Promise<SourceDocument> {
  try {
    const signal = AbortSignal.timeout(15000);
    const origin = new URL(url);
    let target = origin;
    let response: Response;
    for (let redirects = 0; ; redirects++) {
      response = await fetch(target.href, {
        signal,
        redirect: 'manual',
        headers: { 'User-Agent': 'Matchday/1.0 (football statistics importer)' },
      });
      if (![301, 302, 303, 307, 308].includes(response.status)) break;
      const location = response.headers.get('location');
      if (!location || redirects >= 3) throw new Error('Invalid source redirect');
      const next = new URL(location, target);
      // The source currently redirects to localhost. Never follow it into the server's network.
      if (
        next.protocol !== 'https:' ||
        next.username ||
        next.password ||
        next.hostname.replace(/^www\./, '') !== origin.hostname.replace(/^www\./, '')
      )
        throw new Error('Invalid source redirect');
      target = next;
    }
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const text = await response.text();
    if (text.length > 4_000_000) throw new Error('Response too large');
    return { text, fetchedAt: new Date().toISOString() };
  } catch {
    throw new ServiceError(
      'FREE_SOURCE_UNAVAILABLE',
      'Een gratis databron is tijdelijk niet beschikbaar. Probeer later opnieuw.',
    );
  }
}
export class FreeFootballProvider implements FootballDataProvider {
  readonly name = FREE_PROVIDER;
  get cacheNamespace() {
    return `${this.name}:${competitions[this.division].apiId}:${this.year}`;
  }
  readonly fixtureIdPrefix = 'free-fixture-';
  readonly statisticsProvider = CSV_PROVIDER;
  readonly label = 'OpenFootball + Football-Data.co.uk + ESPN-uitslagen';
  readonly warnings = [
    'Gratis bronnen worden periodiek bijgewerkt; dit zijn geen livescores.',
    'Historie omvat maximaal vijf seizoenen in de geselecteerde competitie; voor gepromoveerde teams kan minder data beschikbaar zijn.',
    'xG, grote kansen en events zijn niet beschikbaar; overige statistieken hangen af van de bron.',
  ];
  recentResultChecksFailed = 0;
  private documents = new Map<string, { expires: number; value: Promise<SourceDocument> }>();
  constructor(
    private year: number,
    private read: SourceReader = (url) => downloadSource(url),
    readonly division: Division = 'E0',
    private org?: OrgSeasonReader,
  ) {}
  private doc(url: string, ttl: number) {
    const cached = this.documents.get(url);
    if (cached && cached.expires > Date.now()) return cached.value;
    const value = this.read(url, ttl).catch((e) => {
      this.documents.delete(url);
      throw e;
    });
    this.documents.set(url, { expires: Date.now() + Math.min(ttl, 300) * 1000, value });
    return value;
  }
  private csvUrl(year: number) {
    return `https://www.football-data.co.uk/mmz4281/${String(year).slice(-2)}${String(year + 1).slice(-2)}/${this.division}.csv`;
  }
  /** Completed earlier seasons plus the merged current season, for Model 2.0 features. */
  async modelHistory(fromYear: number): Promise<Fixture[]> {
    const past = await Promise.all(
      Array.from({ length: Math.max(0, this.year - fromYear) }, (_, i) =>
        this.results(fromYear + i),
      ),
    );
    return [...past.flat(), ...(await this.seasonFixtures())];
  }
  // A finished season never changes: reading it once serves every request of this instance.
  private seasons = new Map<number, Promise<Fixture[]>>();
  private results(year: number): Promise<Fixture[]> {
    const read = async () => {
      const url = this.csvUrl(year);
      const document = await this.doc(url, year === this.year ? footballDataTtl() : 2592000);
      return normalizeCsv(document, year, url, false, this.division);
    };
    if (year === this.year) return read();
    const known = this.seasons.get(year);
    if (known) return known;
    const rows = read().catch((error) => {
      this.seasons.delete(year);
      throw error;
    });
    this.seasons.set(year, rows);
    return rows;
  }
  private scoreboardUrl(day: string) {
    return `https://site.web.api.espn.com/apis/site/v2/sports/soccer/${competitions[this.division].espn}/scoreboard?dates=${day.replaceAll('-', '')}&limit=100`;
  }
  /** Scheduled ESPN events for upcoming days (Belgium, Portugal); a missing day never blocks the rest. */
  private async espnSchedule(date?: string | readonly string[]) {
    const rows: Fixture[] = [];
    const days = await Promise.allSettled(
      espnScheduleDates(date).map(async (day) => {
        const url = this.scoreboardUrl(day);
        const doc = await this.doc(url, 21600);
        return scheduleFromScoreboard(
          JSON.parse(doc.text),
          url,
          doc.fetchedAt,
          this.year,
          this.division,
        );
      }),
    );
    for (const day of days)
      if (day.status === 'fulfilled') rows.push(...day.value);
      else console.warn('ESPN schedule unavailable', { division: this.division });
    return rows;
  }
  // One calculation needs the season more than once: for the matches and for their history.
  private season = new Map<boolean, { expires: number; rows: Promise<Fixture[]> }>();
  private sharedSeason(kickoffs: boolean): Promise<Fixture[]> {
    // The complete season also serves a history, never the other way round.
    for (const complete of [true, kickoffs]) {
      const known = this.season.get(complete);
      if (known && known.expires > Date.now()) return known.rows;
    }
    const rows = this.readSeason(undefined, kickoffs);
    const shared = { expires: Date.now() + 60000, rows };
    this.season.set(kickoffs, shared);
    rows.catch(() => {
      if (this.season.get(kickoffs) === shared) this.season.delete(kickoffs);
    });
    return rows;
  }
  async seasonFixtures(date?: string | readonly string[]): Promise<Fixture[]> {
    return date ? this.readSeason(date) : this.sharedSeason(true);
  }
  /** `kickoffs: false` is for a history: only finished matches count there. */
  private async readSeason(date?: string | readonly string[], kickoffs = true) {
    this.recentResultChecksFailed = 0;
    const url = `https://raw.githubusercontent.com/openfootball/football.json/master/${this.year}-${String(this.year + 1).slice(-2)}/${competitions[this.division].file}.1.json`;
    const fixtureUrl = 'https://www.football-data.co.uk/fixtures.csv';
    const [schedule, results, upcoming, org] = await Promise.all([
      // ESPN's scoreboard replaces a missing or dateless OpenFootball calendar and fills the
      // days beyond the short Football-Data horizon; the CSV keeps priority where both exist.
      espnCalendars.includes(this.division)
        ? this.espnSchedule(date)
        : this.doc(url, 21600).then((d) => normalizeSchedule(d, this.year, url, this.division)),
      this.results(this.year),
      this.doc(fixtureUrl, footballDataTtl()).then((d) =>
        normalizeCsv(d, this.year, fixtureUrl, true, this.division),
      ),
      kickoffs && this.org ? this.org(this.division).catch(() => []) : [],
    ]);
    // A second schedule source only completes kickoffs that are still unknown.
    let rows = fillKickoffs(mergeFixtures(schedule, results, upcoming), org);
    // A program request needs only its day; historical repair remains in full-season callers.
    if (date) {
      const days = new Set(typeof date === 'string' ? [date] : date);
      rows = rows.filter((f) => f.sourceDate && days.has(f.sourceDate));
    }
    // Recent final scores may reach ESPN before the periodic CSV. Never query bookmaker odds here.
    const now = Date.now();
    const dates = [
      ...new Set(
        rows
          .filter(
            (f) =>
              Date.parse(f.kickoff) < now &&
              Date.parse(f.kickoff) > now - 7 * 86400000 &&
              (f.status !== 'finished' || !f.statistics),
          )
          .map((f) => f.sourceDate!),
      ),
    ];
    const settled = new Date(now - 86400000).toISOString().slice(0, 10);
    const checks = await Promise.allSettled(
      dates.map(async (date) => {
        const url = this.scoreboardUrl(date);
        // Yesterday and today can still change by the minute, an older day no longer does.
        // What follows the # is never sent. It keeps this copy apart from the calendar of
        // Belgium and Portugal: the same address, but stored for six hours.
        const doc = await this.doc(url + '#results', date < settled ? 3600 : 300);
        return { date, url, doc };
      }),
    );
    for (const check of checks) {
      if (check.status === 'rejected') {
        this.recentResultChecksFailed++;
        console.warn('Recent result source unavailable', { division: this.division });
        continue;
      }
      const { date, url, doc } = check.value;
      try {
        const updated = applyResults(
          rows.filter((f) => f.sourceDate === date),
          JSON.parse(doc.text),
          url,
          doc.fetchedAt,
        );
        const map = new Map(updated.map((f) => [f.id, f]));
        rows = rows.map((f) => map.get(f.id) ?? f);
      } catch {
        this.recentResultChecksFailed++;
        console.warn('Recent result source could not be normalized', {
          division: this.division,
          date,
        });
      }
    }
    return rows;
  }
  private async historical(known?: Fixture[]) {
    const [season, ...sets] = await Promise.all([
      known ?? this.sharedSeason(false),
      ...Array.from({ length: 5 }, (_, i) => this.results(this.year - i)),
    ]);
    return mergeFixtures(
      [],
      [...sets.flat(), ...season.filter((f) => f.status === 'finished')],
      [],
    );
  }
  async leagues() {
    return [competitionLeague(this.division)];
  }
  async fixtures(date: string | readonly string[]) {
    return this.seasonFixtures(date);
  }
  async fixture(id: string, day?: string) {
    const find = (rows: Fixture[]) => rows.find((f) => f.refs[0].externalId === id) ?? null;
    const known = find(await this.seasonFixtures());
    // ESPN's calendar is read two weeks ahead, while the program shows three.
    if (known || !day || !espnCalendars.includes(this.division)) return known;
    return find(await this.seasonFixtures(day));
  }
  async previewData(date: string): Promise<MatchData[]> {
    return this.previewRange(date, 1);
  }
  async previewRange(date: string, days: number): Promise<MatchData[]> {
    const end = new Date(Date.parse(date) + days * 86400000).toISOString().slice(0, 10);
    const season = await this.seasonFixtures();
    const fixtures = season.filter((f) => f.sourceDate! >= date && f.sourceDate! < end);
    if (!fixtures.length) return [];
    const history = await this.historical(season);
    const playedBy = (id: string) => (f: Fixture) => f.home.id === id || f.away.id === id;
    return fixtures.map((fixture) => {
      const [home, away] = [fixture.home, fixture.away].map(({ id }) =>
        before(history.filter(playedBy(id)), fixture.kickoff),
      );
      return {
        fixture,
        homeHistory: home.slice(0, 60),
        awayHistory: away.slice(0, 60),
        h2h: home.filter(playedBy(fixture.away.id)).slice(0, 10),
        source: 'live',
        sourceLabel: this.label,
        updatedAt: new Date().toISOString(),
        warnings: this.warnings,
      };
    });
  }
  async matchHistory(home: string, away: string, cutoff: string) {
    const fixtures = before(await this.historical(), cutoff);
    const includes = (f: Fixture, team: string) =>
      f.home.refs[0].externalId === team || f.away.refs[0].externalId === team;
    return {
      homeHistory: fixtures.filter((f) => includes(f, home)).slice(0, 60),
      awayHistory: fixtures.filter((f) => includes(f, away)).slice(0, 60),
      h2h: fixtures.filter((f) => includes(f, home) && includes(f, away)).slice(0, 10),
    };
  }
  async history(team: string, cutoff: string) {
    return before(await this.historical(), cutoff)
      .filter((f) => f.home.refs[0].externalId === team || f.away.refs[0].externalId === team)
      .slice(0, 60);
  }
  async h2h(home: string, away: string, cutoff: string) {
    return before(await this.historical(), cutoff)
      .filter(
        (f) =>
          [home, away].includes(f.home.refs[0].externalId) &&
          [home, away].includes(f.away.refs[0].externalId),
      )
      .slice(0, 10);
  }
  async statistics(fixture: Fixture) {
    return fixture.statistics;
  }
  async events() {
    return [];
  }
}
