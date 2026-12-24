import { getStore } from '@netlify/blobs';
import type { DailyOdds } from '../../src/domain/dailyOdds';
import { storeName } from './run';
import { weekendEvents, type Event } from './unibet';

/** One record per UTC day, apart from the trial, for later training on odds movement. */
export type DailyRecord = {
  day: string;
  recordedAt: string;
  failed: string[];
  unmapped: string[];
  rows: Omit<Event, 'names'>[];
};
type Store = Pick<ReturnType<typeof getStore>, 'get' | 'setJSON' | 'list'>;
const horizon = 8 * 86400000;
export const dailyStore = (context: string) =>
  getStore({ name: storeName(context) + '-odds', consistency: 'strong' });

/** Later runs on the same day only fill a missing or incomplete record. */
export async function runDaily(store: Store, events: typeof weekendEvents, now = Date.now()) {
  const day = new Date(now).toISOString().slice(0, 10);
  const old = (await store.get(day, { type: 'json' })) as DailyRecord | null;
  if (old && !old.failed.length) return;
  const found = await events(now, now + horizon);
  const rows = found.events
    .filter((e) => Object.keys(e.prices).length)
    .map(({ names: _, ...row }) => row);
  console.log('Daily odds', day, rows.length, found.failed.length);
  if (rows.length <= (old?.rows.length ?? 0)) return;
  await store.setJSON(day, {
    day,
    recordedAt: new Date(now).toISOString(),
    failed: found.failed,
    unmapped: found.unmapped,
    rows,
  } satisfies DailyRecord);
}

export async function dailyStatus(store: Store): Promise<DailyOdds> {
  const days = (await store.list()).blobs.map((b) => b.key).sort();
  const last = days.at(-1);
  const record = last ? ((await store.get(last, { type: 'json' })) as DailyRecord | null) : null;
  return {
    days: days.length,
    last: record && { recordedAt: record.recordedAt, matches: record.rows.length },
  };
}
