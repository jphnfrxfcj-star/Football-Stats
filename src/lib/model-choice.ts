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

const cache = new Map<string, Promise<ModelV2Estimates | null>>();
/** Model 2.0 estimates for one day; null when unavailable. Failures are never fatal. */
export function modelV2Estimates(date: string): Promise<ModelV2Estimates | null> {
  if (isDemo) return Promise.resolve(null);
  let hit = cache.get(date);
  if (!hit) {
    hit = api.modelV2Estimates(date).catch(() => {
      cache.delete(date);
      return null;
    });
    cache.set(date, hit);
  }
  return hit;
}
