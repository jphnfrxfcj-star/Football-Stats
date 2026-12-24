import { canonicalClubName } from '../domain/club-names';
import { fixtureDivision } from '../domain/competitions';
import type { Fixture } from '../domain/models';
import type { BetaMatch, PriceBetaResponse } from '../domain/priceBeta';

/** The match in the closing price list, by reviewed club names and a kickoff within a day. */
export const closingMatch = (matches: BetaMatch[], fixture: Fixture) =>
  matches.find(
    (m) =>
      m.league === fixtureDivision(fixture) &&
      canonicalClubName(m.home) === fixture.home.name &&
      canonicalClubName(m.away) === fixture.away.name &&
      Math.abs(Date.parse(m.kickoff) - Date.parse(fixture.kickoff)) < 86400000,
  ) ?? null;

let last: { at: number; response: PriceBetaResponse } | null = null;
/** One list for every match; a finished answer is reused for ten minutes. */
export async function closingList(signal: AbortSignal): Promise<PriceBetaResponse> {
  if (last && Date.now() - last.at < 600000) return last.response;
  const reply = await fetch('/proef/slotprijs?voor=analyse', {
    signal: AbortSignal.any([signal, AbortSignal.timeout(20000)]),
  });
  if (!reply.ok) throw Error();
  const response = (await reply.json()) as PriceBetaResponse;
  if (!response.busy) last = { at: Date.now(), response };
  return response;
}
