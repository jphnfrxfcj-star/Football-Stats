import type { ProgramResponse } from '../api';
import type { Fixture } from '../domain/models';
import { cachedRead, pendingAlternative, seedRead } from './read-cache';

// Join the underlying network promise, never another screen's abortable wrapper.
// An unavailable or malformed alternative leaves the caller's own endpoint usable.
async function joinedFixtures(other: Promise<unknown>, signal?: AbortSignal) {
  signal?.throwIfAborted();
  const response = await other.catch(() => null);
  signal?.throwIfAborted();
  const fixtures = Array.isArray(response)
    ? response
    : (response as ProgramResponse | null)?.fixtures;
  return Array.isArray(fixtures) ? (fixtures as Fixture[]) : null;
}

export async function readFixtures(
  date: string,
  signal?: AbortSignal,
  refresh = false,
): Promise<Fixture[]> {
  const path = `fixtures?date=${date}`;
  const other = !refresh && pendingAlternative(path, `program?date=${date}`);
  if (other) {
    const fixtures = await joinedFixtures(other, signal);
    if (fixtures) return fixtures;
  }
  return cachedRead(path, signal, refresh);
}

export async function readProgram(
  date: string,
  signal?: AbortSignal,
  refresh = false,
): Promise<ProgramResponse> {
  const path = `program?date=${date}`;
  const other = !refresh && pendingAlternative(path, `fixtures?date=${date}`);
  if (other) {
    const fixtures = await joinedFixtures(other, signal);
    // Let Dashboard fetch prices normally. Do not seed a price-free program entry.
    if (fixtures) return { fixtures, prices: null };
  }
  const raw = await cachedRead<ProgramResponse | Fixture[]>(
    path,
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
