import { getStore } from '@netlify/blobs';
import type { BetaMatch, PriceBeta } from '../../src/domain/priceBeta';
import {
  earlyMatch,
  fixturesUrl,
  pricedRows,
  predictors,
  sources,
  storeName,
  type PriceRow,
} from './run';
import { weekendEvents } from './unibet';

export const betaKey = 'beta/latest';
/** Prices are read again at most every half hour, and only when someone opens the page. */
export const betaFresh = 30 * 60000;

export function groupMatches(rows: PriceRow[]): BetaMatch[] {
  const matches = new Map<string, BetaMatch>();
  for (const r of rows) {
    const match = matches.get(r.id) ?? {
      id: r.id,
      league: r.league,
      home: r.names[0],
      away: r.names[1],
      kickoff: r.kickoff,
      outcomes: [],
    };
    match.outcomes.push({ side: r.side, odd: r.odd, now: r.market, close: r.p });
    matches.set(r.id, match);
  }
  return [...matches.values()].sort((a, b) => a.kickoff.localeCompare(b.kickoff));
}

/** Model 2 for every coming match with early market prices. Separate from the fixed trial. */
export async function runBeta(context: string) {
  const { season, source } = await sources();
  // The weekly file appears at varying moments, so the beta looks more often than the app does.
  const early = await source(fixturesUrl, 'friday-beta:fixtures:v1', 3 * 3600);
  const now = Date.now();
  const { events } = await weekendEvents(
    now,
    now + 7 * 86400000,
    undefined,
    (e) => !!earlyMatch(early, e),
  );
  const today = new Date(now).toISOString().slice(0, 10);
  const matches = groupMatches(pricedRows(events, early, predictors(season, today).v2));
  await getStore({ name: storeName(context), consistency: 'strong' }).setJSON(betaKey, {
    checkedAt: new Date().toISOString(),
    matches,
  } satisfies PriceBeta);
  console.log('Price beta', events.length, matches.length);
}
