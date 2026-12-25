import { useEffect, useState, useSyncExternalStore } from 'react';
import { api, isDemo } from '../api';
import type { ModelV2Estimates } from '../../server/model-v2/estimates';

/**
 * Basis ('current') or Pro ('v2'). Pro shows and uses M2 for BTTS/Over 2.5 and M3 for
 * Over 1.5 in odds, analysis, spotlight and the combi price check. The measurements
 * (registration, exports) never depend on this choice.
 */
export type ModelChoice = 'current' | 'v2';
const storageKey = 'matchday:model';
let choice: ModelChoice = 'current';
try {
  if (!isDemo && typeof localStorage !== 'undefined' && localStorage.getItem(storageKey) === 'v2')
    choice = 'v2';
} catch {
  /* Without storage the choice simply lasts for this visit. */
}
const listeners = new Set<() => void>();
export function setModelChoice(next: ModelChoice) {
  if (isDemo || next === choice) return;
  choice = next;
  try {
    localStorage.setItem(storageKey, next);
  } catch {
    /* ignore */
  }
  listeners.forEach((l) => l());
}
export function useModelChoice(): ModelChoice {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => choice,
    () => 'current',
  );
}

// Undefined while loading, null when no estimate is available. Never show another day's values.
export function useProComparison(date: string | null, retry: number) {
  const [snapshot, setSnapshot] = useState<{ date: string; value: ModelV2Estimates | null }>();
  useEffect(() => {
    if (!date) return;
    let active = true;
    modelV2Estimates(date).then((value) => {
      if (active) setSnapshot({ date, value });
    });
    return () => {
      active = false;
    };
  }, [date, retry]);
  return date && snapshot?.date === date ? snapshot.value : undefined;
}

const maxAge = 30 * 60_000;
/**
 * The server hands out its copy for the same 30 minutes, the CDN and the browser a little
 * longer. Refusing such a copy made Pro disappear for a moment every half hour.
 */
const margin = 5 * 60_000;
const cache = new Map<string, { value: ModelV2Estimates; expires: number }>();
const pending = new Map<string, Promise<ModelV2Estimates | null>>();
/** Share in-flight requests. Reading an older server snapshot never extends its lifetime. */
export function modelV2Estimates(date: string): Promise<ModelV2Estimates | null> {
  if (isDemo) return Promise.resolve(null);
  const now = Date.now();
  for (const [day, entry] of cache) if (entry.expires <= now) cache.delete(day);
  const hit = cache.get(date);
  if (hit) return Promise.resolve(hit.value);
  const active = pending.get(date);
  if (active) return active;
  const request = api
    .modelV2Estimates(date)
    .then((value) => {
      const expires = Math.min(Date.parse(value.generatedAt), Date.now()) + maxAge;
      if (!(expires + margin > Date.now())) return null;
      cache.set(date, { value, expires });
      return value;
    })
    .catch(() => null)
    .finally(() => pending.delete(date));
  pending.set(date, request);
  return request;
}

/** Pro estimates for several consecutive days, merged (combi finder: eight days). */
export async function proEstimatesForDays(
  start: string,
  days: number,
): Promise<ModelV2Estimates | null> {
  if (isDemo) return null;
  const dates = Array.from({ length: days }, (_, i) =>
    new Date(Date.parse(`${start}T12:00:00Z`) + i * 86400000).toISOString().slice(0, 10),
  );
  const parts = (await Promise.all(dates.map(modelV2Estimates))).filter(
    (p): p is ModelV2Estimates => !!p,
  );
  if (!parts.length) return null;
  return {
    ...parts[0],
    fixtures: Object.assign({}, ...parts.map((p) => p.fixtures)),
  };
}
