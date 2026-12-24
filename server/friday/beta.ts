import { getStore } from '@netlify/blobs';
import type { BetaMatch, PriceBeta } from '../../src/domain/priceBeta';
import { sides, type Match } from './model';
import { earlyMatch, fixturesUrl, predictors, sources, storeName, type Predict } from './run';
import { UnibetRefused, weekendEvents, type Event } from './unibet';

export const betaKey = 'beta/latest';
export const startKey = 'beta/started';
/** Prices are read again at most every half hour, and only when someone opens the page. */
export const betaFresh = 30 * 60000;
/** During a refusal, a list with prices may stand in this long. */
const keepPrices = 6 * 3600000;

const ukClock = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Europe/London',
  dateStyle: 'short',
  timeStyle: 'short',
});
/** UK wall time to UTC, in winter and summer. */
export function kickoffOf(m: Pick<Match, 'date' | 'time'>) {
  if (!m.time) return null;
  const wall = Date.parse(`${m.date}T${m.time}:00Z`);
  const shown = Date.parse(ukClock.format(wall).replace(' ', 'T') + ':00Z');
  return new Date(wall - (shown - wall)).toISOString();
}

/** Every coming match with early market prices; Unibet names and prices where available. */
export function betaMatches(
  early: Match[],
  events: Event[],
  predict: Predict,
  now: number,
): BetaMatch[] {
  return early
    .flatMap((m) => {
      const event = events.find((e) => earlyMatch(early, e) === m);
      const kickoff = event?.kickoff ?? kickoffOf(m);
      if (!kickoff || Date.parse(kickoff) <= now) return [];
      const model = predict(m);
      const outcomes = sides.flatMap((side) => {
        const chance = model[side];
        return chance
          ? [{ side, odd: event?.prices[side] ?? null, now: chance.market, close: chance.p }]
          : [];
      });
      if (!outcomes.length) return [];
      return [
        {
          id: [m.league, m.date, m.home].join('|'),
          league: m.league,
          home: event?.names[0] ?? m.home,
          away: event?.names[1] ?? m.away,
          kickoff,
          outcomes,
        },
      ];
    })
    .sort((a, b) => a.kickoff.localeCompare(b.kickoff));
}

/** Model 2 for every coming match with early market prices. Separate from the fixed trial. */
export async function runBeta(context: string) {
  const store = getStore({ name: storeName(context), consistency: 'strong' });
  const { season, source } = await sources();
  // The weekly file appears at varying moments, so the beta looks more often than the app does.
  const early = await source(fixturesUrl, 'friday-beta:fixtures:v2', 3 * 3600);
  const now = Date.now();
  let events: Event[] = [];
  let refused = false;
  if (early.length)
    try {
      ({ events } = await weekendEvents(
        now,
        now + 7 * 86400000,
        undefined,
        (e) => !!earlyMatch(early, e),
      ));
    } catch (error) {
      if (!(error instanceof UnibetRefused)) throw error;
      refused = true;
      console.warn('Price beta: Unibet refused', error.message);
    }
  const today = new Date(now).toISOString().slice(0, 10);
  const matches = betaMatches(early, events, predictors(season, today).v2, now);
  const old = refused ? ((await store.get(betaKey, { type: 'json' })) as PriceBeta | null) : null;
  const priced = old?.matches.some((m) => m.outcomes.some((o) => o.odd !== null));
  if (!priced || now - Date.parse(old!.checkedAt) > keepPrices)
    await store.setJSON(betaKey, {
      checkedAt: new Date().toISOString(),
      matches,
    } satisfies PriceBeta);
  if (refused) await store.setJSON(startKey, { at: now, refused });
  console.log('Price beta', matches.length, events.length);
}
