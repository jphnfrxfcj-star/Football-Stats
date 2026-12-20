import { describe, expect, it, vi } from 'vitest';
import {
  FreeFootballProvider,
  freeTeam,
  londonKickoff,
  mergeFixtures,
  normalizeCsv,
  normalizeSchedule,
  type SourceReader,
} from '../server/providers/free-football';
import { analyze } from '../src/analysis/engine';
import { serverConfig } from '../server/config';
const fetchedAt = '2026-09-11T10:00:00Z';
const doc = (text: string) => ({ text, fetchedAt });
const csvHeader =
  'Div,Date,Time,HomeTeam,AwayTeam,FTHG,FTAG,HTHG,HTAG,HS,AS,HST,AST,HC,AC,HF,AF,HY,AY,HR,AR\n';
const played =
  csvHeader + 'E0,21/08/2026,20:00,Arsenal,Man United,2,1,1,0,15,9,5,2,6,3,9,8,1,2,0,0\n';
const schedule = JSON.stringify({
  matches: [
    {
      date: '2026-08-21',
      time: '20:00',
      team1: 'Arsenal FC',
      team2: 'Manchester United FC',
      score: { ft: [2, 1], ht: [1, 0] },
    },
  ],
});
describe('free source normalization', () => {
  it('maps known team aliases and rejects unreviewed names', () => {
    expect(freeTeam('Man United').id).toBe(freeTeam('Manchester United FC').id);
    expect(freeTeam("Nott'm Forest").id).toBe(freeTeam('Nottingham Forest FC').id);
    expect(() => freeTeam('Unmapped United')).toThrow('teamnaam');
  });
  it('normalizes UK winter and summer kickoff times without inventing unknown times', () => {
    expect(londonKickoff('2026-08-21', '20:00').kickoff).toBe('2026-08-21T19:00:00.000Z');
    expect(londonKickoff('2026-12-21', '20:00').kickoff).toBe('2026-12-21T20:00:00.000Z');
    expect(londonKickoff('2026-08-21').kickoffKnown).toBe(false);
    expect(() => londonKickoff('2026-08-21', '25:00')).toThrow();
  });
  it('imports real zero cards, goals, halftime and stats while retaining missing metrics', () => {
    const f = normalizeCsv(doc(played), 2026, 'https://example.test/results.csv')[0];
    expect(f.homeGoals).toBe(2);
    expect(f.halfAwayGoals).toBe(0);
    expect(f.statistics?.home.redCards).toBe(0);
    expect(f.statistics?.home.shots).toBe(15);
    expect(f.statistics?.home.possession).toBeNull();
    expect(f.statistics?.home.xg).toBeNull();
    expect(f.provenance?.sources[0].fetchedAt).toBe(fetchedAt);
  });
  it('does not convert blank metrics or goals to zero', () => {
    const f = normalizeCsv(
      doc(csvHeader + 'E0,21/08/2026,,Arsenal,Chelsea,,,,,,,,,,,,,,,,\n'),
      2026,
      'https://example.test/results.csv',
    )[0];
    expect(f.status).toBe('scheduled');
    expect(f.homeGoals).toBeNull();
    expect(f.statistics).toBeNull();
    expect(f.kickoffKnown).toBe(false);
  });
  it('handles quoted CSV names and ignores other competitions', () => {
    const rows = normalizeCsv(
      doc(played + 'E1,21/08/2026,20:00,Unknown,Unknown,2,1,1,0,15,9,5,2,6,3,9,8,1,2,0,0\n'),
      2026,
      'test',
    );
    expect(rows).toHaveLength(1);
  });
  it('rejects malformed or negative data', () => {
    expect(() => normalizeCsv(doc('<html>Unavailable</html>'), 2026, 'test')).toThrow();
    expect(() => normalizeCsv(doc(played.replace(',15,9,', ',-1,9,')), 2026, 'test')).toThrow();
  });
});
describe('source reconciliation', () => {
  it('merges a fixture only once and preserves metrics and source stamps', () => {
    const open = normalizeSchedule(doc(schedule), 2026, 'open'),
      csv = normalizeCsv(doc(played), 2026, 'csv');
    const merged = mergeFixtures(open, csv, []);
    expect(merged).toHaveLength(1);
    expect(merged[0].statistics?.home.corners).toBe(6);
    expect(merged[0].provenance?.sources).toHaveLength(2);
    expect(merged[0].provenance?.conflicts).toEqual([]);
  });
  it('keeps fixture identity across rescheduling and flags conflicting scores', () => {
    const open = normalizeSchedule(
      doc(schedule.replace('2026-08-21', '2026-08-22').replace('[2,1]', '[3,1]')),
      2026,
      'open',
    );
    const csv = normalizeCsv(doc(played), 2026, 'csv');
    const result = mergeFixtures(open, csv, []);
    expect(result).toHaveLength(1);
    expect(result[0].homeGoals).toBe(2);
    expect(result[0].sourceDate).toBe('2026-08-21');
    expect(result[0].provenance?.conflicts).toHaveLength(2);
  });
  it('never erases known results with a rolling upcoming row', () => {
    const csv = normalizeCsv(doc(played), 2026, 'results');
    const upcoming = normalizeCsv(
      doc('Div,Date,Time,HomeTeam,AwayTeam\nE0,21/08/2026,20:00,Arsenal,Man United\n'),
      2026,
      'fixtures',
      true,
    );
    const result = mergeFixtures([], csv, upcoming)[0];
    expect(result.status).toBe('finished');
    expect(result.homeGoals).toBe(2);
    expect(result.statistics?.home.corners).toBe(6);
  });
  it('does not attach the current rolling fixture feed to an old season', () => {
    expect(
      normalizeCsv(
        doc('Div,Date,Time,HomeTeam,AwayTeam\nE0,21/08/2026,20:00,Arsenal,Chelsea\n'),
        2024,
        'fixtures',
        true,
      ),
    ).toEqual([]);
  });
});
describe('free provider', () => {
  it('uses no API key by default and still validates the optional paid adapter', () => {
    const env = { SUPABASE_URL: 'https://example.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'test' };
    expect(serverConfig(env).provider).toBe('free-football');
    expect(() => serverConfig({ ...env, FOOTBALL_PROVIDER: 'api-football' })).toThrow(
      'API_FOOTBALL_KEY',
    );
    expect(() => serverConfig({ ...env, FOOTBALL_PROVIDER: 'unknown' })).toThrow(
      'FOOTBALL_PROVIDER',
    );
  });
  it('reuses source documents across history, H2H, list and detail', async () => {
    const calls: string[] = [];
    const reader: SourceReader = async (url) => {
      calls.push(url);
      if (url.includes('espn.com')) return doc(JSON.stringify({ events: [] }));
      if (url.includes('githubusercontent')) return doc(schedule);
      if (url.endsWith('fixtures.csv'))
        return doc('Div,Date,Time,HomeTeam,AwayTeam\nE0,12/09/2026,15:00,Arsenal,Chelsea\n');
      return doc(
        played.replaceAll('2026', String(2000 + Number(url.match(/mmz4281\/(\d{2})/)![1]))),
      );
    };
    const provider = new FreeFootballProvider(2026, reader);
    const fixtures = await provider.fixtures('2026-09-12');
    expect(fixtures).toHaveLength(1);
    const [history, h2h] = await Promise.all([
      provider.history('arsenal', fixtures[0].kickoff),
      provider.h2h('arsenal', 'manchester-united', fixtures[0].kickoff),
    ]);
    expect(history).toHaveLength(5);
    expect(h2h).toHaveLength(5);
    expect(await provider.fixture(fixtures[0].refs[0].externalId)).not.toBeNull();
    expect(new Set(calls).size).toBe(calls.length);
    expect(calls.filter((url) => !url.includes('espn.com'))).toHaveLength(7);
    const analysis = analyze({
      fixture: fixtures[0],
      homeHistory: history,
      awayHistory: [],
      h2h: [],
      source: 'live',
      updatedAt: fetchedAt,
      warnings: [],
    });
    expect(analysis.home[0].markets.over25.percentage).toBe(100);
  });
});

it('supports both observed OpenFootball score formats and empty fixture lists', () => {
  const fixture = normalizeSchedule(
    doc(
      JSON.stringify({
        matches: [{ date: '2026-09-05', team1: 'Arsenal FC', team2: 'Chelsea FC', score: [0, 0] }],
      }),
    ),
    2026,
    'open',
  )[0];
  expect(fixture.status).toBe('finished');
  expect(fixture.homeGoals).toBe(0);
  expect(fixture.halfHomeGoals).toBeNull();
  expect(normalizeCsv(doc('Div,Date,Time,HomeTeam,AwayTeam\n'), 2026, 'fixtures', true)).toEqual(
    [],
  );
});

it('returns the same cutoff-safe histories in one batch as individual source reads', async () => {
  const provider = new FreeFootballProvider(2026, async (url) =>
    doc(
      url.includes('githubusercontent')
        ? JSON.stringify({ matches: [] })
        : url.includes('espn.com')
          ? JSON.stringify({ events: [] })
          : url.includes('/2627/')
            ? played
            : csvHeader,
    ),
  );
  const cutoff = '2026-09-12T14:00:00Z';
  const groups = await provider.matchHistory('arsenal', 'manchester-united', cutoff);
  expect(groups.homeHistory).toEqual(await provider.history('arsenal', cutoff));
  expect(groups.awayHistory).toEqual(await provider.history('manchester-united', cutoff));
  expect(groups.h2h).toEqual(await provider.h2h('arsenal', 'manchester-united', cutoff));
  expect(groups.homeHistory).toHaveLength(1);
  expect(
    (await provider.matchHistory('arsenal', 'manchester-united', '2026-08-20T00:00:00Z')).h2h,
  ).toEqual([]);
});

it('skips historical downloads for empty periods and reuses the loaded season for previews', async () => {
  const calls: string[] = [];
  const provider = new FreeFootballProvider(2026, async (url) => {
    calls.push(url);
    return doc(
      url.includes('githubusercontent')
        ? schedule
        : url.includes('espn.com')
          ? JSON.stringify({ events: [] })
          : url.endsWith('fixtures.csv')
            ? 'Div,Date,Time,HomeTeam,AwayTeam\nE0,12/09/2026,15:00,Arsenal,Chelsea\n'
            : played.replaceAll('2026', String(2000 + Number(url.match(/mmz4281\/(\d{2})/)![1]))),
    );
  });
  const season = vi.spyOn(provider, 'seasonFixtures');
  expect(await provider.previewRange('2026-10-01', 8)).toEqual([]);
  expect(calls.filter((url) => url.includes('mmz4281'))).toHaveLength(1);
  season.mockClear();
  const previews = await provider.previewRange('2026-09-12', 1);
  expect(season).toHaveBeenCalledTimes(1);
  expect(previews).toHaveLength(1);
  expect(previews[0].homeHistory).toHaveLength(5);
  expect(previews[0].homeHistory).toEqual(
    await provider.history('arsenal', previews[0].fixture.kickoff),
  );
});
describe('kickoff placeholders and empty times', () => {
  const round = (time: string | undefined, date = '2026-12-19', count = 3) =>
    Array.from({ length: count }, (_, i) => ({
      round: 'Matchday 17',
      date,
      ...(time ? { time } : {}),
      team1: ['Arsenal FC', 'Chelsea FC', 'Liverpool FC'][i],
      team2: ['Fulham FC', 'Everton FC', 'Brentford FC'][i],
    }));
  it('treats one shared slot for a whole round as an unknown kickoff', () => {
    const rows = normalizeSchedule(doc(JSON.stringify({ matches: round('15:00') })), 2026, 'open');
    expect(rows.every((f) => f.kickoffKnown === false)).toBe(true);
    expect(rows.every((f) => f.sourceDate === '2026-12-19')).toBe(true);
    expect(rows[0].provenance?.conflicts[0]).toContain('plaatshoudertijd');
  });
  it('keeps real times when a round has different slots or too few matches', () => {
    const mixed = round('15:00');
    mixed[1] = { ...mixed[1], time: '17:30' };
    const varied = normalizeSchedule(doc(JSON.stringify({ matches: mixed })), 2026, 'open');
    expect(varied.every((f) => f.kickoffKnown === true)).toBe(true);
    const small = normalizeSchedule(
      doc(JSON.stringify({ matches: round('15:00', '2026-12-19', 2) })),
      2026,
      'open',
    );
    expect(small.every((f) => f.kickoffKnown === true)).toBe(true);
    const noRound = round('15:00').map(({ round: _round, ...m }) => m);
    expect(
      normalizeSchedule(doc(JSON.stringify({ matches: noRound })), 2026, 'open').every(
        (f) => f.kickoffKnown === true,
      ),
    ).toBe(true);
  });
  it('lets a second source confirm a placeholder round', () => {
    const open = normalizeSchedule(doc(JSON.stringify({ matches: round('15:00') })), 2026, 'open');
    const csv = normalizeCsv(
      doc(csvHeader + 'E0,19/12/2026,17:30,Arsenal,Fulham,,,,,,,,,,,,,,,,\n'),
      2026,
      'csv',
      true,
    );
    const arsenal = mergeFixtures(open, [], csv).find((f) => f.home.name === 'Arsenal')!;
    expect(arsenal.kickoffKnown).toBe(true);
    expect(arsenal.kickoff).toBe('2026-12-19T17:30:00.000Z');
  });
  it('does not let a row without a time erase a known kickoff on the same date', () => {
    const open = normalizeSchedule(
      doc(
        JSON.stringify({
          matches: [{ date: '2026-12-19', time: '17:30', team1: 'Arsenal FC', team2: 'Fulham FC' }],
        }),
      ),
      2026,
      'open',
    );
    const csv = normalizeCsv(
      doc(csvHeader + 'E0,19/12/2026,,Arsenal,Fulham,,,,,,,,,,,,,,,,\n'),
      2026,
      'csv',
      true,
    );
    expect(csv[0].kickoffKnown).toBe(false);
    const [merged] = mergeFixtures(open, [], csv);
    expect(merged.kickoffKnown).toBe(true);
    expect(merged.kickoff).toBe('2026-12-19T17:30:00.000Z');
    expect(merged.provenance?.fields.kickoff).toBe('openfootball');
    expect(merged.provenance?.conflicts).toContain(
      'Een bron zonder aftraptijd; de eerder bekende aftrap blijft behouden.',
    );
  });
  it('follows a rescheduled date even when the new row has no time', () => {
    const open = normalizeSchedule(
      doc(
        JSON.stringify({
          matches: [{ date: '2026-12-19', time: '17:30', team1: 'Arsenal FC', team2: 'Fulham FC' }],
        }),
      ),
      2026,
      'open',
    );
    const csv = normalizeCsv(
      doc(csvHeader + 'E0,20/12/2026,,Arsenal,Fulham,,,,,,,,,,,,,,,,\n'),
      2026,
      'csv',
      true,
    );
    const [merged] = mergeFixtures(open, [], csv);
    expect(merged.sourceDate).toBe('2026-12-20');
    expect(merged.kickoffKnown).toBe(false);
  });
});

describe('londonKickoff with reused time-zone formatters', () => {
  // Reference: the previous implementation, which built a new formatter for every kickoff.
  const reference = (date: string, time: string, timeZone: string) => {
    const desired = Date.parse(`${date}T${time}:00Z`);
    const formatter = new Intl.DateTimeFormat('en-GB', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    });
    let guess = desired;
    for (let i = 0; i < 2; i++) {
      const p = Object.fromEntries(
        formatter.formatToParts(new Date(guess)).map((part) => [part.type, part.value]),
      );
      guess +=
        desired - Date.parse(`${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:${p.second}Z`);
    }
    return new Date(guess).toISOString();
  };
  it('matches the per-call formatter for every league zone across a season and DST changes', () => {
    const zones = [
      'Europe/London',
      'Europe/Madrid',
      'Europe/Rome',
      'Europe/Paris',
      'Europe/Berlin',
    ];
    const days: string[] = [];
    for (let d = Date.parse('2025-08-01'); d <= Date.parse('2026-05-31'); d += 86400000)
      days.push(new Date(d).toISOString().slice(0, 10));
    // Includes the changeover days themselves and the hour that does not or twice exists.
    days.push('2025-10-26', '2026-03-29');
    for (const zone of zones)
      for (const day of days)
        for (const time of ['00:30', '01:30', '02:30', '12:30', '20:45'])
          expect(londonKickoff(day, time, zone).kickoff).toBe(reference(day, time, zone));
  });
  it('keeps unknown kickoffs and validation unchanged', () => {
    expect(londonKickoff('2026-03-29', undefined, 'Europe/Rome')).toEqual({
      kickoff: '2026-03-29T00:00:00.000Z',
      kickoffKnown: false,
    });
    expect(() => londonKickoff('2026-03-29', '24:00', 'Europe/Rome')).toThrow();
  });
});

it('loads the Belgian programme and keeps repeated historical pairings in the analysis', async () => {
  const csv = (date: string, homeGoals = '', awayGoals = '') =>
    `B1,${date},20:00,Genk,Gent,${homeGoals},${awayGoals},,,,,,,,,,,,,,`;
  const reader: SourceReader = async (url) => {
    if (url.endsWith('fixtures.csv')) return doc(csvHeader + csv('21/08/2026'));
    if (url.includes('/2627/B1.csv'))
      return doc(csvHeader + csv('08/08/2026', '1', '0').replace('Genk,Gent', 'Gent,Genk'));
    if (url.endsWith('/B1.csv'))
      return doc(csvHeader + csv('12/09/2025', '2', '1') + '\n' + csv('12/04/2026', '0', '1'));
    throw new Error('Belgium should work without an OpenFootball calendar');
  };
  const b1 = new FreeFootballProvider(2026, reader, 'B1');
  const [fixture] = await b1.fixtures('2026-08-21');
  expect(fixture).toMatchObject({
    id: 'free-fixture-2026-genk-vs-gent',
    kickoff: '2026-08-21T19:00:00.000Z',
    league: { id: 'free-league-b1' },
  });
  const [preview] = await b1.previewData('2026-08-21');
  expect(preview.h2h).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ id: 'free-fixture-2025-genk-vs-gent-2025-09-12', homeGoals: 2 }),
      expect.objectContaining({ id: 'free-fixture-2025-genk-vs-gent-2026-04-12', homeGoals: 0 }),
    ]),
  );
});
