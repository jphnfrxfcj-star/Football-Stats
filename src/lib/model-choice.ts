import { useSyncExternalStore } from 'react';
import { api, isDemo } from '../api';
import type { ModelV2Estimates } from '../../server/model-v2/estimates';

/**
 * Which model the viewer wants to see. This only changes what is displayed: the combi
 * finder, spotlight and Model 2.0 measurement always keep using their own fixed rules.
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

/** Markets for which Model 2.0 has its own estimate. */
export const MODEL_V2_MARKETS = ['btts', 'over25'] as const;

const maxAge = 30 * 60_000;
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
      if (!(expires > Date.now())) return null;
      cache.set(date, { value, expires });
      return value;
    })
    .catch(() => null)
    .finally(() => pending.delete(date));
  pending.set(date, request);
  return request;
}
