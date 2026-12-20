import { expect, it, vi, afterEach } from 'vitest';
import { normalizeUnibet, unibetMatchOdds, unibetOdds } from '../server/providers/unibet';
const now = Date.parse('2026-09-13T10:00:00Z');
const event = {
  id: 1,
  homeName: 'Leeds United',
  awayName: 'Newcastle United',
  start: '2026-09-14T19:00:00Z',
  state: 'NOT_STARTED',
  sport: 'FOOTBALL',
  groupId: 1000094985,
};
const offer = {
  eventId: 1,
  criterion: { id: 1001159926 },
  tags: ['BET_BUILDER'],
  outcomes: [
    {
      id: 2,
      odds: 1350,
      line: 1500,
      type: 'OT_OVER',
      status: 'OPEN',
      changedDate: '2026-09-13T09:00:00Z',
    },
  ],
};
it('maps reviewed Belgian total lines and thousandth odds with identifiers', () => {
  expect(normalizeUnibet({ events: [event], betOffers: [offer] }, now)[0]).toMatchObject({
    home: 'Leeds',
    away: 'Newcastle',
    bookmaker: 'Unibet België',
    market: 'over15',
    decimal: 1.35,
    eventId: '1',
    outcomeId: '2',
    betBuilderEligible: true,
    observedAt: new Date(now).toISOString(),
    updatedAt: '2026-09-13T09:00:00Z',
  });
});
it('never treats other periods, team totals, suspended prices or started events as prematch odds', () => {
  for (const changed of [
    { ...offer, criterion: { id: 999 } },
    { ...offer, eventId: 2 },
    { ...offer, outcomes: [{ ...offer.outcomes[0], status: 'SUSPENDED' }] },
    { ...offer, outcomes: [{ ...offer.outcomes[0], line: 2000 }] },
    { ...offer, outcomes: [{ ...offer.outcomes[0], odds: 1000 }] },
  ])
    expect(normalizeUnibet({ events: [event], betOffers: [changed] }, now)).toHaveLength(0);
  for (const changed of [
    { ...event, state: 'STARTED' },
    { ...event, groupId: 2 },
    { ...event, start: '2026-09-12T19:00:00Z' },
    { ...event, homeName: 'Unknown club' },
  ])
    expect(normalizeUnibet({ events: [changed], betOffers: [offer] }, now)).toHaveLength(0);
});
it('maps full-time result and BTTS but does not confuse draw-no-bet with a win', () => {
  const offers = [
    {
      ...offer,
      criterion: { id: 1001159858 },
      outcomes: [{ ...offer.outcomes[0], type: 'OT_ONE' }],
    },
    {
      ...offer,
      criterion: { id: 1001642858 },
      outcomes: [{ ...offer.outcomes[0], type: 'OT_YES' }],
    },
    {
      ...offer,
      criterion: { id: 1001159666 },
      outcomes: [{ ...offer.outcomes[0], type: 'OT_ONE' }],
    },
  ];
  expect(normalizeUnibet({ events: [event], betOffers: offers }, now).map((q) => q.market)).toEqual(
    ['home', 'btts'],
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});
it('loads only the requested event and rejects matching teams on a different date', async () => {
  vi.useFakeTimers();
  vi.setSystemTime(now);
  const { demoFixtures } = await import('../src/demo/data');
  const fixture = {
    ...demoFixtures('2026-09-14')[0],
    kickoff: event.start,
    home: { ...demoFixtures('2026-09-14')[0].home, name: 'Leeds' },
    away: { ...demoFixtures('2026-09-14')[0].away, name: 'Newcastle' },
  };
  const call = vi
    .fn<typeof fetch>()
    .mockImplementation(
      async (url) =>
        new Response(
          JSON.stringify(
            String(url).includes('listView')
              ? { events: [{ event: { ...event, id: 999, homeName: 'Arsenal' } }, { event }] }
              : { events: [event], betOffers: [offer] },
          ),
        ),
    );
  vi.stubGlobal('fetch', call);
  const service = {
    cached: async (_key: string, _ttl: number, loader: () => Promise<unknown>) => loader(),
  };
  const report = await unibetMatchOdds(service as never, fixture);
  expect(report.quotes).toHaveLength(1);
  expect(call).toHaveBeenCalledTimes(2);
  expect(String(call.mock.calls[1][0])).toContain('/event/1.json');
  call.mockClear();
  expect(
    (await unibetMatchOdds(service as never, { ...fixture, kickoff: '2026-09-15T19:00:00Z' }))
      .quotes,
  ).toHaveLength(0);
  expect(call).toHaveBeenCalledTimes(1);
});

it('scopes program prices before the global 24-event limit without caching partial aggregates', async () => {
  vi.useFakeTimers();
  vi.setSystemTime(now);
  const { demoFixtures } = await import('../src/demo/data');
  const fixture = {
    ...demoFixtures('2026-09-14')[0],
    kickoff: event.start,
    home: { ...demoFixtures('2026-09-14')[0].home, name: 'Leeds' },
    away: { ...demoFixtures('2026-09-14')[0].away, name: 'Newcastle' },
  };
  const earlier = Array.from({ length: 25 }, (_, i) => ({
    event: { ...event, id: 100 + i, homeName: 'Arsenal', start: '2026-09-13T15:00:00Z' },
  }));
  const call = vi
    .fn<typeof fetch>()
    .mockImplementation(
      async (url) =>
        new Response(
          JSON.stringify(
            String(url).includes('listView')
              ? { events: String(url).includes('premier_league') ? [...earlier, { event }] : [] }
              : { events: [event], betOffers: [offer] },
          ),
        ),
    );
  vi.stubGlobal('fetch', call);
  const keys: string[] = [];
  const service = {
    cached: async (key: string, _ttl: number, loader: () => Promise<unknown>) => {
      keys.push(key);
      return loader();
    },
  };
  const result = await unibetOdds(service as never, [fixture]);
  expect(result.quotes).toHaveLength(1);
  expect(
    call.mock.calls.filter(([url]) => String(url).includes('betoffer')).map(([url]) => String(url)),
  ).toEqual([expect.stringContaining('/event/1.json')]);
  expect(keys).not.toContain('odds:unibet-be:v4');
});

it('retains the actual observation time when unchanged event odds are served from cache', async () => {
  vi.useFakeTimers();
  vi.setSystemTime(now);
  const { demoFixtures } = await import('../src/demo/data');
  const fixture = {
    ...demoFixtures('2026-09-14')[0],
    kickoff: event.start,
    home: { ...demoFixtures('2026-09-14')[0].home, name: 'Leeds' },
    away: { ...demoFixtures('2026-09-14')[0].away, name: 'Newcastle' },
  };
  const call = vi
    .fn<typeof fetch>()
    .mockImplementation(
      async (url) =>
        new Response(
          JSON.stringify(
            String(url).includes('listView')
              ? { events: [{ event }] }
              : { events: [event], betOffers: [offer] },
          ),
        ),
    );
  vi.stubGlobal('fetch', call);
  const cache = new Map<string, unknown>();
  const service = {
    cached: async (key: string, _ttl: number, load: () => Promise<unknown>) => {
      if (!cache.has(key)) cache.set(key, await load());
      return cache.get(key);
    },
  };
  const first = await unibetMatchOdds(service as never, fixture);
  vi.setSystemTime(now + 60000);
  const second = await unibetMatchOdds(service as never, fixture);
  expect(second.quotes[0].observedAt).toBe(first.quotes[0].observedAt);
  expect(second.quotes[0].updatedAt).toBe(offer.outcomes[0].changedDate);
  expect(call).toHaveBeenCalledTimes(2);
});

it('never pairs two unknown clubs just because both names are unrecognised', async () => {
  vi.useFakeTimers();
  vi.setSystemTime(now);
  const { demoFixtures } = await import('../src/demo/data');
  const base = demoFixtures('2026-09-14')[0];
  const fixture = {
    ...base,
    kickoff: event.start,
    home: { ...base.home, name: 'Unknown Home FC' },
    away: { ...base.away, name: 'Unknown Away FC' },
  };
  const stranger = { ...event, id: 77, homeName: 'Mystery City', awayName: 'Nowhere Rovers' };
  const call = vi
    .fn<typeof fetch>()
    .mockImplementation(
      async (url) =>
        new Response(
          JSON.stringify(
            String(url).includes('listView')
              ? { events: [{ event: stranger }] }
              : { events: [stranger], betOffers: [] },
          ),
        ),
    );
  vi.stubGlobal('fetch', call);
  const service = {
    cached: async (_key: string, _ttl: number, loader: () => Promise<unknown>) => loader(),
  };
  await unibetOdds(service as never, [fixture]);
  await unibetMatchOdds(service as never, fixture);
  expect(call.mock.calls.some(([url]) => String(url).includes('betoffer'))).toBe(false);
});

it('keeps Spanish prices when another league fails and some list or offer items are malformed', async () => {
  vi.useFakeTimers();
  vi.setSystemTime(now);
  const { demoFixtures } = await import('../src/demo/data');
  const { competitionLeague } = await import('../src/domain/competitions');
  const base = demoFixtures('2026-09-14')[0];
  const spanish = { ...event, groupId: 1000095049, homeName: 'Villarreal', awayName: 'Real Betis' };
  const fixture = {
    ...base,
    league: competitionLeague('SP1'),
    kickoff: event.start,
    home: { ...base.home, name: 'Villarreal' },
    away: { ...base.away, name: 'Betis' },
  };
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  const call = vi.fn<typeof fetch>(async (url) => {
    if (String(url).includes('premier_league'))
      return new Response('private response', { status: 503 });
    if (String(url).includes('la_liga'))
      return Response.json({ events: [{ event: null }, { event: spanish }] });
    return Response.json({ events: [spanish], betOffers: [{ eventId: null }, offer] });
  });
  vi.stubGlobal('fetch', call);
  const service = {
    cached: async (_key: string, _ttl: number, loader: () => Promise<unknown>) => loader(),
  };
  try {
    const report = await unibetOdds(service as never, [base, fixture]);
    expect(report.quotes).toHaveLength(1);
    expect(report.quotes[0]).toMatchObject({ home: 'Villarreal', away: 'Betis', market: 'over15' });
    expect(report.message).toContain('Sommige wedstrijden');
    expect(call).toHaveBeenCalledTimes(3);
    expect(warn).toHaveBeenCalledWith('Unibet request failed', {
      division: 'E0',
      stage: 'list',
      reason: 'http-503',
    });
    expect(JSON.stringify(warn.mock.calls)).not.toContain('private response');
  } finally {
    warn.mockRestore();
  }
});

it('does not turn a malformed league list into a cached empty success', async () => {
  const { demoFixtures } = await import('../src/demo/data');
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.stubGlobal('fetch', async () => Response.json({ events: [{ event: null }] }));
  const service = {
    cached: async (_key: string, _ttl: number, loader: () => Promise<unknown>) => loader(),
  };
  try {
    await expect(unibetOdds(service as never, [demoFixtures('2026-09-14')[0]])).rejects.toThrow(
      'Unibet leagues unavailable',
    );
    expect(warn).toHaveBeenCalledWith('Unibet request failed', {
      division: 'E0',
      stage: 'list',
      reason: 'schema',
    });
  } finally {
    warn.mockRestore();
  }
});

const resultOffer = {
  eventId: event.id,
  criterion: { id: 1001159858 },
  outcomes: ['OT_ONE', 'OT_CROSS', 'OT_TWO'].map((type, index) => ({
    type,
    id: index + 10,
    status: 'OPEN',
    odds: 2100 + index * 100,
    changedDate: '2026-09-13T09:00:00Z',
  })),
};

async function programFeed(raw: unknown) {
  vi.useFakeTimers();
  vi.setSystemTime(now);
  const { demoFixtures } = await import('../src/demo/data');
  const base = demoFixtures('2026-09-14')[0];
  const fixture = {
    ...base,
    kickoff: event.start,
    home: { ...base.home, name: 'Leeds' },
    away: { ...base.away, name: 'Newcastle' },
  };
  const fetcher = vi.fn<typeof fetch>(async (url) =>
    String(url).includes('listView')
      ? Response.json({ events: [{ event, betOffers: raw }] })
      : Response.json({ events: [event], betOffers: [offer, resultOffer] }),
  );
  vi.stubGlobal('fetch', fetcher);
  const cache = new Map<string, unknown>();
  const service = {
    cached: async (key: string, _ttl: number, loader: () => Promise<unknown>) => {
      if (!cache.has(key)) cache.set(key, await loader());
      return cache.get(key);
    },
  };
  return {
    fetcher,
    fixture,
    load: (mode: 'program' | 'full' = 'program', f = fixture) =>
      unibetOdds(service as never, [f], mode),
  };
}

it('uses one complete listed 1X2 without an event read, preserves observation time and keeps full markets independent', async () => {
  const { fetcher, load, fixture } = await programFeed([resultOffer]);
  const first = await load();
  expect(first.quotes.map((q) => q.market)).toEqual(['home', 'draw', 'away']);
  vi.advanceTimersByTime(60000);
  expect((await load()).quotes).toEqual(first.quotes);
  expect((await load('program', { ...fixture, kickoff: '2026-09-14T20:00:00Z' })).quotes).toEqual(
    [],
  );
  expect(fetcher).toHaveBeenCalledOnce();
  expect((await load('full')).quotes.map((q) => q.market)).toContain('over15');
  expect(fetcher).toHaveBeenCalledTimes(2);
});

it.each([
  { offers: [{ ...resultOffer, eventId: 99 }] },
  { offers: [{ ...resultOffer, outcomes: resultOffer.outcomes.slice(1) }] },
  {
    offers: [
      {
        ...resultOffer,
        outcomes: resultOffer.outcomes.map((o) => ({ ...o, status: 'SUSPENDED' })),
      },
    ],
  },
  { offers: [{ ...resultOffer, criterion: { id: 5 } }] },
  { offers: [null] },
  { offers: undefined },
])(
  'falls back to the event when the list cannot supply the entire market ($#)',
  async ({ offers }) => {
    const { fetcher, load } = await programFeed(offers);
    expect(
      (await load()).quotes.filter((q) => ['home', 'draw', 'away'].includes(q.market)),
    ).toHaveLength(3);
    expect(fetcher).toHaveBeenCalledTimes(2);
  },
);

it('reads the Belgian list and matches Jupiler Pro League events on clubs and kickoff only', async () => {
  vi.useFakeTimers();
  vi.setSystemTime(now);
  const { competitionLeague } = await import('../src/domain/competitions');
  const { freeTeam } = await import('../server/providers/free-football');
  const belgian = {
    ...event,
    id: 7,
    homeName: 'KRC Genk',
    awayName: 'Zulte-Waregem',
    groupId: 2000000001, // Belgian group id is not pinned
  };
  const fixture = {
    id: 'free-fixture-2026-genk-vs-waregem',
    league: competitionLeague('B1'),
    home: freeTeam('Genk'),
    away: freeTeam('Waregem'),
    kickoff: event.start,
    kickoffKnown: true,
    status: 'scheduled' as const,
    venue: null,
    homeGoals: null,
    awayGoals: null,
    halfHomeGoals: null,
    halfAwayGoals: null,
    statistics: null,
  };
  const call = vi.fn<typeof fetch>().mockImplementation(
    async (url) =>
      new Response(
        JSON.stringify(
          String(url).includes('listView')
            ? {
                events: [
                  { event: belgian },
                  { event: { ...belgian, id: 8, homeName: 'Unknown FC', awayName: 'KAA Gent' } },
                ],
              }
            : { events: [belgian], betOffers: [{ ...offer, eventId: 7 }] },
        ),
      ),
  );
  vi.stubGlobal('fetch', call);
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  const service = {
    cached: async (_key: string, _ttl: number, loader: () => Promise<unknown>) => loader(),
  };
  const report = await unibetOdds(service as never, [fixture as never]);
  expect(String(call.mock.calls[0][0])).toContain('listView/football/belgium/jupiler_pro_league/all/matches.json');
  expect(report.quotes.length).toBeGreaterThan(0);
  expect(warn).toHaveBeenCalledWith('Unibet club not mapped', {
    division: 'B1',
    unmapped: ['Unknown FC'],
  });
  // A different kickoff never pairs, whatever the names.
  expect(
    (await unibetOdds(service as never, [{ ...fixture, kickoff: '2026-09-15T19:00:00Z' } as never]))
      .quotes,
  ).toHaveLength(0);
});
