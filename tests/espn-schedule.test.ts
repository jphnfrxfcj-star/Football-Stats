import { afterEach, describe, expect, it, vi } from 'vitest';
import { espnScheduleDates, scheduleFromScoreboard } from '../server/providers/espn-schedule';
import { FreeFootballProvider, type SourceReader } from '../server/providers/free-football';
import { canonicalClubName } from '../src/domain/club-names';

const fetchedAt = '2026-12-20T19:00:00.000Z';
const doc = (text: string) => ({ text, fetchedAt });
const event = (date: string, home: string, away: string, status = 'STATUS_SCHEDULED') => ({
  competitions: [
    {
      date,
      status: { type: { name: status, completed: status === 'STATUS_FULL_TIME' } },
      competitors: [
        { homeAway: 'home', team: { displayName: home } },
        { homeAway: 'away', team: { displayName: away } },
      ],
    },
  ],
});
// ESPN's Belgian names as published for 26 December 2026.
const day26 = {
  events: [
    event('2026-12-26T12:30Z', 'Club Brugge', 'Royal Charleroi SC'),
    event('2026-12-26T15:00Z', 'KV Kortrijk', 'Cercle Brugge KSV'),
    event('2026-12-26T17:15Z', 'OH Leuven', 'KVC Westerlo'),
    event('2026-12-26T19:45Z', 'RAAL La Louvière', 'Waasland-Beveren'),
    event('2026-12-26T19:45Z', 'Standard Liege', 'Union St.-Gilloise'),
    event('2026-12-26T19:45Z', 'Unknown Club', 'KAA Gent'),
    event('2026-12-26T19:45Z', 'Racing Genk', 'Zulte-Waregem', 'STATUS_POSTPONED'),
  ],
};

afterEach(() => vi.useRealTimers());

describe('ESPN schedule for the Jupiler Pro League', () => {
  it('maps every current ESPN club name to a reviewed club with a logo', () => {
    for (const name of [
      'Anderlecht',
      'Antwerp',
      'Club Brugge',
      'Cercle Brugge KSV',
      'Royal Charleroi SC',
      'Racing Genk',
      'KAA Gent',
      'KV Kortrijk',
      'Lommel SK',
      'KV Mechelen',
      'OH Leuven',
      'RAAL La Louvière',
      'Sint-Truidense',
      'Standard Liege',
      'Union St.-Gilloise',
      'Waasland-Beveren',
      'KVC Westerlo',
      'Zulte-Waregem',
    ])
      expect(canonicalClubName(name), name).not.toBeNull();
    expect(canonicalClubName('Racing Genk')).toBe('Genk');
    expect(canonicalClubName('Zulte-Waregem')).toBe('Waregem');
  });

  it('turns scheduled events into fixtures with Football-Data ids, skipping unknown or moved ones', () => {
    const rows = scheduleFromScoreboard(day26, 'espn://26', fetchedAt, 2026, 'B1');
    expect(rows.map((f) => f.id)).toEqual([
      'free-fixture-2026-club-brugge-vs-charleroi',
      'free-fixture-2026-kortrijk-vs-cercle-brugge',
      'free-fixture-2026-oud-heverlee-leuven-vs-westerlo',
      'free-fixture-2026-raal-la-louviere-vs-beveren',
      'free-fixture-2026-standard-vs-st.-gilloise',
    ]);
    expect(rows[0]).toMatchObject({
      kickoff: '2026-12-26T12:30:00.000Z',
      kickoffKnown: true,
      sourceDate: '2026-12-26',
      status: 'scheduled',
      league: { id: 'free-league-b1' },
    });
    expect(rows.every((f) => f.home.logo && f.away.logo)).toBe(true);
    expect(rows[0].provenance?.fields.kickoff).toBe('espn-scoreboard');
  });

  it('reads requested days from a week back to three weeks ahead, or a default window', () => {
    const now = Date.parse('2026-12-20T19:00:00Z');
    expect(
      espnScheduleDates(['2026-12-26', '2026-12-26', '2027-02-01', '2026-12-01'], now),
    ).toEqual(['2026-12-26']);
    expect(espnScheduleDates('2026-12-19', now)).toEqual(['2026-12-19']);
    const all = espnScheduleDates(undefined, now);
    expect(all[0]).toBe('2026-12-13');
    expect(all).toContain('2026-12-26');
    expect(all).toHaveLength(21);
  });

  it('adds ESPN days beyond the CSV horizon; the CSV wins where both have the match', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-20T19:00:00Z'));
    const header =
      'Div,Date,Time,HomeTeam,AwayTeam,FTHG,FTAG,FTR,HTHG,HTAG,HTR,HS,AS,HST,AST,HF,AF,HC,AC,HY,AY,HR,AR';
    const reader: SourceReader = async (url) => {
      if (url.endsWith('fixtures.csv'))
        return doc(`${header}\nB1,26/12/2026,12:30,Club Brugge,Charleroi,,,,,,,,,,,,,,,,,,`);
      if (url.endsWith('/B1.csv')) return doc(header);
      if (url.includes('bel.1/scoreboard?dates=20261226')) return doc(JSON.stringify(day26));
      throw new Error(`unexpected ${url}`);
    };
    const b1 = new FreeFootballProvider(2026, reader, 'B1');
    const fixtures = await b1.fixtures('2026-12-26');
    expect(fixtures.map((f) => `${f.home.name}-${f.away.name}`)).toEqual([
      'Club Brugge-Charleroi',
      'Kortrijk-Cercle Brugge',
      'Oud-Heverlee Leuven-Westerlo',
      'RAAL La Louviere-Beveren',
      'Standard-St. Gilloise',
    ]);
    // One row for the shared match, with the CSV kickoff as source.
    expect(fixtures[0].provenance?.fields.kickoff).toBe('football-data-co-uk');
  });
});

it('applies ESPN final scores for Waregem and Genk (ESPN: Zulte-Waregem, Racing Genk)', async () => {
  const { applyResults } = await import('../server/providers/espn-results');
  const [fixture] = scheduleFromScoreboard(
    { events: [event('2026-12-19T19:45Z', 'Royal Charleroi SC', 'Racing Genk')] },
    'espn://19',
    fetchedAt,
    2026,
    'B1',
  );
  const final = {
    events: [
      {
        id: '1',
        competitions: [
          {
            date: '2026-12-19T19:45Z',
            status: { type: { name: 'STATUS_FULL_TIME', completed: true } },
            competitors: [
              { homeAway: 'home', score: '2', team: { displayName: 'Royal Charleroi SC' } },
              { homeAway: 'away', score: '1', team: { displayName: 'Racing Genk' } },
            ],
          },
        ],
      },
    ],
  };
  const [result] = applyResults([fixture], final, 'espn://19', fetchedAt);
  expect(result).toMatchObject({ status: 'finished', homeGoals: 2, awayGoals: 1 });
});

it('maps the Unibet name Sporting de Charleroi to Charleroi', () => {
  expect(canonicalClubName('Sporting de Charleroi')).toBe('Charleroi');
});

it.each([
  ['B1', 'Standard Liege', 'Union St.-Gilloise'],
  ['P1', 'Braga', 'FC Porto'],
] as const)(
  'shows a final score of %s within minutes, although the calendar is kept for hours',
  async (division, home, away) => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const day = Date.parse('2026-12-26T00:00:00Z');
    const at = (time: string) => vi.setSystemTime(new Date(`2026-12-26T${time}:00Z`));
    const store = new Map<string, { expires: number; document: { text: string } }>();
    const asked: string[] = [];
    // The shared store of the app: a copy is used until it expires.
    const read: SourceReader = async (url, ttl) => {
      const known = store.get(url);
      if (known && known.expires > Date.now()) return known.document as never;
      let text = 'Div,Date,Time,HomeTeam,AwayTeam,FTHG,FTAG';
      if (url.includes('/scoreboard')) {
        asked.push(url);
        const final = Date.now() > day + 16.5 * 3600000;
        const match = event(
          '2026-12-26T14:30Z',
          home,
          away,
          final ? 'STATUS_FULL_TIME' : 'STATUS_SCHEDULED',
        );
        const [competition] = match.competitions;
        const scored = competition.competitors.map((team, i) => ({
          ...team,
          score: final ? String(2 - i) : '0',
        }));
        text = JSON.stringify({
          events: url.includes('dates=20261226')
            ? [{ id: '1', competitions: [{ ...competition, competitors: scored }] }]
            : [],
        });
      }
      const document = { text, fetchedAt: new Date().toISOString() };
      store.set(url, { document, expires: Date.now() + ttl * 1000 });
      return document;
    };
    const status = async () => {
      const [match] = await new FreeFootballProvider(2026, read, division).fixtures('2026-12-26');
      return [match.status, match.homeGoals, match.awayGoals];
    };
    at('14:00');
    expect(await status()).toEqual(['scheduled', null, null]);
    // Before the match has started there is nothing to check besides the calendar.
    expect(asked).toHaveLength(1);
    at('16:26');
    expect(await status()).toEqual(['scheduled', null, null]);
    at('16:32');
    expect(await status()).toEqual(['finished', 2, 1]);
    // The calendar itself was read once; the fresh score has a copy of its own.
    expect(asked.filter((url) => !url.endsWith('#results'))).toHaveLength(1);
  },
);
