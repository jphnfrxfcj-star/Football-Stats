import { afterEach, expect, it, vi } from 'vitest';
import { FreeFootballProvider, type SourceReader } from '../server/providers/free-football';
import { MultiLeagueProvider } from '../server/providers/multi-league';
import { feeds } from '../server/friday/clubs';
import { canonicalClubName } from '../src/domain/club-names';
import { clubLogo } from '../src/domain/club-assets';
import {
  additionalClubs,
  clubGroups,
  competitions,
  divisions,
  dutchClubs,
  portugueseClubs,
} from '../src/domain/competitions';
import { spanishClubs } from '../src/domain/spanish-clubs';

const fetchedAt = '2026-12-24T19:00:00.000Z';
const header = 'Div,Date,Time,HomeTeam,AwayTeam,FTHG,FTAG\n';
afterEach(() => vi.useRealTimers());

// Football-Data names of the last five seasons.
const names = {
  N1: 'Cambuur,Nijmegen,Go Ahead Eagles,PSV Eindhoven,AZ Alkmaar,Sparta Rotterdam,Groningen,Zwolle,Heerenveen,Telstar,Willem II,Utrecht,Excelsior,For Sittard,Den Haag,Feyenoord,Twente,Ajax,Heracles,Volendam,NAC Breda,Almere City,Waalwijk,Vitesse,FC Emmen',
  P1: 'Estoril,Maritimo,Guimaraes,Estrela,Porto,Benfica,Gil Vicente,Moreirense,Santa Clara,Sp Lisbon,Alverca,Academico Viseu,Rio Ave,Nacional,Arouca,Famalicao,Casa Pia,Sp Braga,AVS,Tondela,Farense,Boavista,Chaves,Portimonense,Vizela,Pacos Ferreira',
};
it('maps every club of the last five seasons to its own reviewed club with a crest', () => {
  for (const [division, clubs] of [
    ['N1', dutchClubs],
    ['P1', portugueseClubs],
  ] as const) {
    const mapped = names[division].split(',').map((name) => canonicalClubName(name));
    expect([...mapped].sort()).toEqual(Object.keys(clubs).sort());
    for (const name of mapped) expect(clubLogo(name!), name!).not.toBeNull();
  }
});
it('never uses one name for two clubs', () => {
  const all = Object.entries({ ...additionalClubs, ...spanishClubs }).flatMap(([name, aliases]) => [
    ...new Set([name, ...aliases]),
  ]);
  expect(all.filter((name, i) => all.indexOf(name) !== i)).toEqual([]);
  expect(Object.values(clubGroups).flatMap((g) => Object.keys(g))).toHaveLength(
    Object.keys(additionalClubs).length,
  );
});
it('uses the same reviewed Unibet lists as the weekend test', () => {
  for (const division of divisions)
    expect([competitions[division].unibet, competitions[division].group]).toEqual([
      'football/' + feeds[division].path,
      feeds[division].group,
    ]);
});
it('takes the Dutch calendar from OpenFootball and the Portuguese one from ESPN', async () => {
  vi.useFakeTimers({ now: new Date('2026-12-24T19:00:00Z') });
  const reader: SourceReader = async (url) => ({
    fetchedAt,
    text: url.endsWith('nl.1.json')
      ? JSON.stringify({
          matches: [
            { date: '2027-01-10', time: '14:30', team1: 'Feyenoord Rotterdam', team2: 'PSV' },
          ],
        })
      : url.includes('por.1/scoreboard')
        ? JSON.stringify({
            events: [
              {
                competitions: [
                  {
                    date: '2027-01-10T20:00Z',
                    status: { type: { name: 'STATUS_SCHEDULED' } },
                    competitors: [
                      { homeAway: 'home', team: { displayName: 'Braga' } },
                      { homeAway: 'away', team: { displayName: 'FC Porto' } },
                    ],
                  },
                ],
              },
            ],
          })
        : header,
  });
  const [dutch] = await new FreeFootballProvider(2026, reader, 'N1').fixtures('2027-01-10');
  expect(dutch).toMatchObject({
    id: 'free-fixture-2026-feyenoord-vs-psv',
    kickoff: '2027-01-10T13:30:00.000Z',
    league: { name: 'Eredivisie' },
  });
  const urls: string[] = [];
  const [match] = await new FreeFootballProvider(
    2026,
    (url, ttl) => (urls.push(url), reader(url, ttl)),
    'P1',
  ).fixtures('2027-01-10');
  expect(match).toMatchObject({
    id: 'free-fixture-2026-braga-vs-porto',
    kickoff: '2027-01-10T20:00:00.000Z',
  });
  expect(urls.some((url) => url.includes('githubusercontent'))).toBe(false);
});
it('leaves only the failing extra league out', async () => {
  const provider = new MultiLeagueProvider(2026, async (url) => {
    if (url.includes('nl.1.json')) return { fetchedAt, text: 'broken' };
    return {
      fetchedAt,
      text: url.includes('githubusercontent')
        ? JSON.stringify({
            matches: url.endsWith('en.1.json')
              ? [{ date: '2027-01-10', time: '14:30', team1: 'Arsenal FC', team2: 'Chelsea FC' }]
              : [],
          })
        : url.includes('espn')
          ? JSON.stringify({ events: [] })
          : header,
    };
  });
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  expect(await provider.fixtures('2027-01-10')).toHaveLength(1);
  expect(warn).toHaveBeenCalledWith('Extra league data unavailable', {
    division: 'N1',
    code: 'SOURCE_FORMAT_CHANGED',
  });
});
