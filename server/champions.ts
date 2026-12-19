import { ZodError } from 'zod';
import type { ChampionsDay, ChampionsMatch } from '../src/domain/champions';
import type { Repository } from './repositories/supabase';

export const champions = {
  code: 'CL',
  provider: 'football-data.org',
  timezone: 'Europe/Brussels',
  calendar: true,
  results: true,
  odds: true,
  model: false,
} as const;

export function championsEnabled(env = process.env) {
  return (
    env.DEMO_MODE === 'false' &&
    env.CHAMPIONS_LEAGUE_ENABLED !== 'false' &&
    (!env.FOOTBALL_PROVIDER || env.FOOTBALL_PROVIDER.trim() === 'free-football') &&
    !!env.FOOTBALL_DATA_ORG_KEY?.trim()
  );
}

export const emptyDay = (status: 'disabled' | 'unavailable'): ChampionsDay => ({
  status,
  observedAt: null,
  matches: [],
});

export type Snapshot = {
  observedAt: string;
  next: number;
  failed: boolean;
  days: Record<string, ChampionsMatch[]>;
};
export const cacheKey = (season: number) => 'calendar:org:' + champions.code + ':v1:' + season;

// Read only one day's projection. A single JSONB row atomically moves postponed games.
export async function championsDay(
  repo: Pick<Repository, 'db'>,
  season: number,
  date: string,
): Promise<ChampionsDay> {
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
    date < season + '-07-01' ||
    date >= season + 1 + '-07-01'
  )
    return emptyDay('disabled');
  const { data, error } = await repo.db
    .from('provider_cache')
    .select(
      'observed:data->>observedAt,next:data->>next,failed:data->>failed,matches:data->days->d' +
        date.replaceAll('-', ''),
    )
    .eq('cache_key', cacheKey(season))
    .gt('expires_at', new Date().toISOString())
    .maybeSingle();
  if (error || !data) return emptyDay('unavailable');
  const row = data as unknown as {
    observed: string;
    next: string;
    failed: string;
    matches: ChampionsMatch[] | null;
  };
  return {
    status: row.failed === 'true' || Date.now() > Number(row.next) + 600000 ? 'stale' : 'ready',
    observedAt: row.observed,
    matches: row.matches ?? [],
  };
}

type Store = Pick<
  Repository,
  'lock' | 'unlock' | 'cache' | 'cached' | 'rateLimit' | 'cacheReadyThrough'
>;
const halfHour = 1800000;
const day = 86400000;
export async function refreshChampions(
  repo: Store,
  season: number,
  today: string,
  load: () => Promise<ChampionsMatch[]>,
) {
  const key = cacheKey(season);
  const marker = key + ':fresh';
  if ((await repo.cacheReadyThrough([marker], Date.now())) || !(await repo.lock(key))) return;
  try {
    if (await repo.cacheReadyThrough([marker], Date.now())) return;
    const previous = await repo.cached<Snapshot>(key);
    const now = Date.now();
    if (previous && previous.next > now) return;
    let snapshot: Snapshot;
    try {
      if (!(await repo.rateLimit('provider:football-data-org', 9, 60))) throw new Error('budget');
      const matches = await load();
      const ids = new Set(matches.map((m) => m.id));
      if (
        !matches.length ||
        ids.size !== matches.length ||
        (previous &&
          Object.values(previous.days)
            .flat()
            .some((m) => !ids.has(m.id)))
      )
        throw new Error('partial');
      const days: Snapshot['days'] = {};
      for (const m of matches) (days['d' + m.date.replaceAll('-', '')] ??= []).push(m);
      const active = !!days['d' + today.replaceAll('-', '')];
      // 23:00 UTC falls at midnight or 01:00 on the next Brussels day.
      const tomorrow = Date.parse(today + 'T23:00:00Z');
      snapshot = {
        days,
        observedAt: new Date(now).toISOString(),
        failed: false,
        next: active ? now + halfHour : Math.min(now + day, tomorrow),
      };
    } catch (e) {
      console.warn(
        'Champions League refresh unavailable',
        e instanceof ZodError
          ? e.issues.slice(0, 3).map((i) => [i.path.join('.'), i.code])
          : e instanceof Error && 'code' in e
            ? e.code
            : e instanceof Error &&
                /^(Invalid CL|Incomplete CL|Missing CL|partial$|budget$)/.test(e.message)
              ? e.message.slice(0, 60)
              : 'coverage',
      );
      await repo.cache(marker, true, 1800);
      if (previous && !previous.failed)
        await repo.cache(key, { ...previous, failed: true, next: now + halfHour }, 7 * 86400);
      return;
    }
    await repo.cache(key, snapshot, 7 * 86400);
    await repo.cache(marker, true, Math.max(1, Math.floor((snapshot.next - Date.now()) / 1000)));
    return {
      days: Object.keys(snapshot.days).length,
      matches: Object.values(snapshot.days).flat().length,
    };
  } finally {
    await repo.unlock(key);
  }
}
