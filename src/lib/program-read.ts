import type { ProgramResponse } from '../api';
import type { Fixture } from '../domain/models';
import { cachedRead, seedRead } from './read-cache';

export async function readProgram(
  date: string,
  signal?: AbortSignal,
  refresh = false,
): Promise<ProgramResponse> {
  const raw = await cachedRead<ProgramResponse | Fixture[]>(
    `program?date=${date}`,
    signal,
    refresh,
    undefined,
    (response) => {
      // Only a new response can seed Analyse. Revisiting a day must not renew its TTL.
      const fixtures = Array.isArray(response) ? response : response?.fixtures;
      if (Array.isArray(fixtures)) seedRead(`fixtures?date=${date}`, fixtures);
    },
  );
  if (Array.isArray(raw)) return { fixtures: raw, prices: null };
  const fixtures = Array.isArray(raw?.fixtures) ? raw.fixtures : [];
  const prices = raw?.prices;
  const now = Date.now();
  // A list can already be several minutes old when the program reaches the browser.
  const valid =
    prices?.report?.quotes?.length &&
    prices.report.quotes.every((quote) => {
      const age = now - Date.parse(quote.observedAt ?? '');
      return age >= 0 && age < 300000;
    });
  return { fixtures, prices: valid ? prices : null };
}
