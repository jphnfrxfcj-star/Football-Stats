import { afterEach, expect, it, vi } from 'vitest';
import { unibetOdds } from '../server/providers/unibet';
import type { FootballService } from '../server/service';
import { demoFixtures } from '../src/demo/data';
import { competitionLeague, competitions } from '../src/domain/competitions';
import { spanishClubs } from '../src/domain/spanish-clubs';

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it('limits event requests to three, preserves kickoff order and reuses successful prices after partial failure', async () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-09-13T10:00:00Z'));
  const clubs = Object.keys(spanishClubs);
  const events = Array.from({ length: 12 }, (_, index) => ({
    id: index + 1,
    homeName: clubs[2 * index],
    awayName: clubs[2 * index + 1],
    start: new Date(Date.now() + (index + 1) * 3600000).toISOString(),
    state: 'NOT_STARTED',
    sport: 'FOOTBALL',
    groupId: competitions.SP1.group,
  }));
  const base = demoFixtures('2026-09-14')[0];
  const fixtures = events.map((event) => ({
    ...base,
    id: String(event.id),
    league: competitionLeague('SP1'),
    kickoff: event.start,
    home: { ...base.home, name: event.homeName },
    away: { ...base.away, name: event.awayName },
  }));
  const cache = new Map<string, unknown>();
  const service = {
    async cached<T>(key: string, _ttl: number, loader: () => Promise<T>) {
      if (cache.has(key)) return cache.get(key) as T;
      const data = await loader();
      cache.set(key, data);
      return data;
    },
  } as FootballService;
  let active = 0,
    peak = 0;
  const attempts: number[] = [];
  const failures = new Set([2, 8]);
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.stubGlobal('fetch', async (url: string) => {
    if (url.includes('listView/'))
      return Response.json({ events: [...events].reverse().map((event) => ({ event })) });
    const id = Number(url.match(/event\/(\d+)\.json/)?.[1]);
    attempts.push(id);
    peak = Math.max(peak, ++active);
    await new Promise((resolve) => setTimeout(resolve, id % 3 === 1 ? 80 : 10));
    active--;
    if (failures.delete(id)) return new Response(null, { status: 503 });
    return Response.json({
      events: [events[id - 1]],
      betOffers: [
        {
          eventId: id,
          criterion: { id: 1001642858 },
          outcomes: [{ id: 100 + id, type: 'OT_YES', status: 'OPEN', odds: 1800 }],
        },
      ],
    });
  });
  const load = async () => {
    const result = unibetOdds(service, fixtures);
    await vi.runAllTimersAsync();
    return result;
  };
  const partial = await load();
  expect(peak).toBe(3);
  expect(attempts).toHaveLength(12);
  expect(partial.quotes.map((q) => q.eventId)).toEqual([
    '1',
    '3',
    '4',
    '5',
    '6',
    '7',
    '9',
    '10',
    '11',
    '12',
  ]);
  expect(partial.message).toContain('Sommige wedstrijden');
  const recovered = await load();
  expect(attempts.slice(12).sort()).toEqual([2, 8]);
  expect(recovered.quotes.map((q) => q.eventId)).toEqual(events.map((e) => String(e.id)));
  expect(recovered.quotes.filter((q) => !['2', '8'].includes(q.eventId!))).toEqual(partial.quotes);
  const warm = await load();
  expect(warm.quotes).toEqual(recovered.quotes);
  expect(attempts).toHaveLength(14);
});
