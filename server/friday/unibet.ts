import { z } from 'zod';
import { clubName, feeds } from './clubs';

const root = 'https://eu.offering-api.kambicdn.com/offering/v2018/ubbe/';
const eventSchema = z.object({
  id: z.number().int(),
  homeName: z.string(),
  awayName: z.string(),
  start: z.string().datetime(),
  state: z.string(),
  sport: z.string(),
  groupId: z.number(),
});
const offerSchema = z.object({
  eventId: z.number(),
  criterion: z.object({ id: z.number() }),
  outcomes: z.array(
    z.object({
      type: z.string(),
      line: z.number().optional(),
      odds: z.number().optional(),
      status: z.string(),
    }),
  ),
});
export type PriceKey = 'H' | 'D' | 'A' | '>1.5' | '<1.5' | '>2.5' | '<2.5';
export type Event = {
  id: string;
  league: string;
  home: string;
  away: string;
  /** Unibet names, for display. */
  names: [string, string];
  kickoff: string;
  /** Local matchday at Football-Data.co.uk (UK time). */
  date: string;
  prices: Partial<Record<PriceKey, number>>;
  observedAt: string | null;
};
const ukDay = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/London' });
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Unibet refuses this server for a while, typically two to three hours. */
export class UnibetRefused extends Error {}
export type Reader = (path: string) => Promise<unknown>;
export const readKambi: Reader = async (path) => {
  for (let attempt = 0; ; attempt++) {
    try {
      const query = (path.includes('?') ? '&' : '?') + 'lang=en_GB&market=BE';
      const r = await fetch(root + path + query, {
        signal: AbortSignal.timeout(12000),
      });
      if (!r.ok) throw new Error('http-' + r.status);
      return await r.json();
    } catch (error) {
      if (attempt === 2) throw error;
      await wait(2000 * (attempt + 1));
    }
  }
};
const valid = <T>(rows: unknown, schema: z.ZodType<T>) =>
  (Array.isArray(rows) ? rows : []).flatMap((row) => {
    const parsed = schema.safeParse(row);
    return parsed.success ? [parsed.data] : [];
  });

/** Match result and goals prices; other markets and closed outcomes are ignored. */
export function eventPrices(raw: unknown, id: string): Event['prices'] {
  const prices: Event['prices'] = {};
  const offers = valid((raw as { betOffers?: unknown }).betOffers, offerSchema);
  for (const offer of offers.filter((o) => String(o.eventId) === id))
    for (const o of offer.outcomes) {
      if (o.status !== 'OPEN' || !o.odds || o.odds <= 1000) continue;
      let key: PriceKey | undefined;
      if (offer.criterion.id === 1001159858)
        key = ({ OT_ONE: 'H', OT_CROSS: 'D', OT_TWO: 'A' } as Record<string, PriceKey>)[o.type];
      if (offer.criterion.id === 1001159926 && (o.line === 1500 || o.line === 2500)) {
        const line = o.line === 1500 ? '1.5' : '2.5';
        if (o.type === 'OT_OVER') key = `>${line}`;
        if (o.type === 'OT_UNDER') key = `<${line}`;
      }
      if (key) prices[key] = o.odds / 1000;
    }
  return prices;
}

/**
 * Unibet stops an answer at 2,000 offers without an error; only `range` tells. Ten matches with
 * all their markets have 7,000, so the last ones silently had no prices. Match result (2) and
 * goals (6) are about 180 offers per match.
 */
const offersPath = (events: Event[]) =>
  `betoffer/event/${events.map((e) => e.id).join(',')}.json?type=2,6`;
const rangeSchema = z.object({ range: z.object({ size: z.number(), total: z.number() }) });
function cutOff(raw: unknown) {
  const parsed = rangeSchema.safeParse(raw);
  return parsed.success && parsed.data.range.total > parsed.data.range.size;
}

/** Every open match between `from` and `to`, with current prices. */
export async function weekendEvents(
  from: number,
  to: number,
  read: Reader = readKambi,
  /** Skips the price request for matches that are not needed. */
  wanted: (event: Event) => boolean = () => true,
) {
  const events: Event[] = [];
  const unmapped: string[] = [];
  const failed: string[] = [];
  let answered = false;
  for (const [league, { path, group }] of Object.entries(feeds)) {
    let raw: unknown;
    try {
      raw = await read(`listView/football/${path}/all/matches.json`);
    } catch (error) {
      failed.push(league);
      // Three refusals in a row mean the feed is closed to us now; asking on would not help.
      if (failed.length === 3 && !answered) throw new UnibetRefused(String(error));
      continue;
    }
    answered = true;
    const rows = valid((raw as { events?: unknown }).events, z.object({ event: eventSchema })).map(
      (row) => row.event,
    );
    for (const e of rows) {
      const start = Date.parse(e.start);
      if (e.groupId !== group || e.sport !== 'FOOTBALL' || e.state !== 'NOT_STARTED') continue;
      if (start <= from || start >= to) continue;
      const home = clubName(league, e.homeName),
        away = clubName(league, e.awayName);
      if (!home || !away || home === away) {
        unmapped.push(`${league}: ${e.homeName} - ${e.awayName}`);
        continue;
      }
      const event: Event = {
        id: String(e.id),
        league,
        home,
        away,
        names: [e.homeName, e.awayName],
        kickoff: new Date(start).toISOString(),
        date: ukDay.format(start),
        prices: {},
        observedAt: null,
      };
      if (wanted(event)) events.push(event);
    }
  }
  const batches: Event[][] = [];
  for (let i = 0; i < events.length; i += 5) batches.push(events.slice(i, i + 5));
  for (const batch of batches) {
    try {
      const raw = await read(offersPath(batch));
      if (cutOff(raw)) {
        if (batch.length === 1) throw new Error('cut off');
        // Never keep half an answer: ask for these matches one by one, after the others.
        batches.push(...batch.map((e) => [e]));
        continue;
      }
      const observedAt = new Date().toISOString();
      for (const e of batch) Object.assign(e, { prices: eventPrices(raw, e.id), observedAt });
    } catch {
      failed.push(...batch.map((e) => e.id));
    }
  }
  if (failed.length) console.warn('Friday trial: Unibet partly unavailable', failed);
  if (unmapped.length) console.warn('Unibet club not mapped', unmapped);
  return { events, unmapped, failed };
}
