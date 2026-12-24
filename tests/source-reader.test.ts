import { expect, it, vi } from 'vitest';
import {
  FreeFootballProvider,
  normalizeCsv,
  type SourceDocument,
} from '../server/providers/free-football';
import { sourceReader, trimResults } from '../server/providers/source-reader';

const fetchedAt = '2026-12-20T19:00:00.000Z';
const doc = (text: string): SourceDocument => ({ text, fetchedAt });
const url = 'https://www.football-data.co.uk/mmz4281/2627/E0.csv';
const header =
  'Div,Date,Time,HomeTeam,AwayTeam,FTHG,FTAG,FTR,HTHG,HTAG,HTR,Referee,HS,AS,HST,AST,HF,AF,HC,AC,HY,AY,HR,AR,B365H,B365D,B365A,Notes';
const season = `\uFEFF${header}
E0,21/08/2026,20:00,Arsenal,Man United,2,1,H,1,0,H,"Taylor, A",15,9,5,2,8,9,6,3,1,2,0,0,1.5,4,6,"a ""quoted"" note"
E0,22/08/2026,15:00,Chelsea,Everton,0,0,D,0,0,D,M Oliver,7,8,,1,10,11,4,5,0,0,0,1,1.8,3.5,4.2,
`;

it('drops the unused columns of a season without changing a single match', () => {
  const small = trimResults(doc(season));
  expect(normalizeCsv(small, 2026, url)).toEqual(normalizeCsv(doc(season), 2026, url));
  expect(normalizeCsv(small, 2026, url)).toHaveLength(2);
  expect(small.fetchedAt).toBe(fetchedAt);
  expect(small.text.length).toBeLessThan(season.length * 0.7);
  expect(small.text).not.toMatch(/B365|Taylor|quoted/);
});

it('leaves a file it cannot read as it is, so the normal reading reports the problem', () => {
  const broken = doc('Div,Date\n"E0,21/08/2026');
  expect(trimResults(broken)).toBe(broken);
  expect(() => normalizeCsv(trimResults(doc('<html></html>')), 2026, url)).toThrow();
});

it('keeps the full file for the price models and a compact copy for the analyses', async () => {
  const store = new Map<string, SourceDocument>();
  const cached = vi.fn(async (key: string, _ttl: number, load: () => Promise<any>) => {
    if (!store.has(key)) store.set(key, await load());
    return store.get(key) as any;
  });
  const download = vi.fn(async () => doc(season));
  const read = sourceReader(cached, download);
  expect((await read(url, 60)).text).not.toContain('B365');
  expect((await read(url, 60)).text).not.toContain('B365');
  expect(download).toHaveBeenCalledExactlyOnceWith(url);
  expect(store.get(`free-football:source:v1:${url}`)?.text).toBe(season);
  expect(cached.mock.calls.every(([, ttl]) => ttl === 60)).toBe(true);
  // The short list of coming matches and all other sources are read as before.
  for (const other of [
    'https://www.football-data.co.uk/fixtures.csv',
    'https://site.web.api.espn.com/x?dates=20261226',
  ])
    expect((await read(other, 60)).text).toBe(season);
  expect([...store.keys()].filter((key) => key.includes(':results:'))).toHaveLength(1);
});

it('reads a finished season once and never changes the shared rows', async () => {
  const freeze = (value: unknown) => {
    if (!value || typeof value !== 'object' || Object.isFrozen(value)) return;
    Object.freeze(value);
    Object.values(value).forEach(freeze);
  };
  const past = `${header}\nE0,21/08/2025,20:00,Arsenal,Man United,3,1,H,1,0,H,,15,9,5,2,8,9,6,3,1,2,0,0,1.5,4,6,\n`;
  const read = vi.fn(async (source: string) =>
    doc(
      source.includes('openfootball')
        ? JSON.stringify({ matches: [] })
        : source.endsWith('fixtures.csv')
          ? header
          : source === url
            ? season
            : source.includes('/2526/')
              ? past
              : header,
    ),
  );
  const provider = new FreeFootballProvider(2026, read);
  const history = () =>
    provider.matchHistory('arsenal', 'manchester-united', '2026-12-26T00:00:00Z');
  const first = await history();
  expect(first.h2h.map((f) => f.homeGoals)).toEqual([2, 3]);
  freeze(await Promise.all((provider as any).seasons.values()));
  freeze(await provider.seasonFixtures());
  freeze(first);
  expect(await history()).toEqual(first);
  await provider.previewRange('2026-12-26', 1);
  expect(read.mock.calls.filter(([source]) => source.includes('/2526/'))).toHaveLength(1);
});
