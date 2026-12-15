import { useSyncExternalStore } from 'react';
import { today } from '../demo/data';

// One chosen day for Wedstrijden, Matchanalyse and Odds & kansen during a visit.
// It is not stored: a reload or new visit starts at today again.
let shared = today();
const listeners = new Set<() => void>();

export const sharedDate = () => shared;

export function setSharedDate(next: string) {
  if (!next || next === shared) return;
  shared = next;
  for (const notify of listeners) notify();
}

export function useSharedDate() {
  return useSyncExternalStore(
    (notify) => {
      listeners.add(notify);
      return () => listeners.delete(notify);
    },
    sharedDate,
    sharedDate,
  );
}

/** For tests only. */
export function resetSharedDate() {
  shared = today();
  for (const notify of listeners) notify();
}
