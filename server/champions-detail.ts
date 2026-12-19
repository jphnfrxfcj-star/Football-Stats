import { BusyError } from './errors';
import type {
  ChampionsMatch,
  ChampionsPrices,
  ChampionsReport,
  HistoryMatch,
} from '../src/domain/champions';
import type { Repository } from './repositories/supabase';
import { cacheKey, type Snapshot } from './champions';

export function reportFor(
  snapshot: Snapshot,
  season: number,
  id: string,
  archive: HistoryMatch[],
): ChampionsReport | null {
  const current = Object.values(snapshot.days).flat();
  const target = current.find((m) => m.id === id);
  if (!target) return null;
  const since = season - 4 + '-07-01';
  const completed: HistoryMatch[] = current.flatMap((m) =>
    m.status === 'finished' && m.score
      ? [
          {
            date: m.date,
            home: m.home,
            away: m.away,
            homeId: m.homeId,
            awayId: m.awayId,
            score: m.score,
          },
        ]
      : [],
  );
  const games = [...archive.filter((m) => m.date < season + '-07-01'), ...completed]
    .filter((m) => m.date >= since && m.date < target.date)
    .sort((a, b) => b.date.localeCompare(a.date));
  const involves = (club: string) => (m: HistoryMatch) => m.homeId === club || m.awayId === club;
  const home = games.filter(involves(target.homeId));
  return {
    since,
    season,
    home: home.slice(0, 5),
    away: games.filter(involves(target.awayId)).slice(0, 5),
    meetings: home.filter(involves(target.awayId)),
  };
}

type Prices = Record<string, ChampionsPrices>;
type Store = Pick<Repository, 'lock' | 'unlock' | 'cached' | 'cache'>;
const upcoming = (m: ChampionsMatch) =>
  m.status === 'scheduled' && !!m.kickoff && Date.parse(m.kickoff) > Date.now();

// Share one competition list across all requested dates. A calendar revision invalidates every quote.
export async function championsPrices(
  repo: Store,
  season: number,
  date: string,
  load: (matches: ChampionsMatch[]) => Promise<Prices>,
): Promise<Prices> {
  const snapshot = await repo.cached<Snapshot>(cacheKey(season));
  if (!snapshot || snapshot.failed || Date.now() > snapshot.next + 600000) return {};
  const selected = snapshot.days['d' + date.replaceAll('-', '')]?.filter(upcoming);
  if (!selected?.length) return {};
  const key = 'odds:cl:list:v1:' + season;
  type Batch = { calendar: string; prices: Prices; until: number };
  const read = async () => {
    const batch = await repo.cached<Batch>(key);
    return batch?.calendar === snapshot.observedAt ? batch : null;
  };
  const filter = (batch: Batch | null) => {
    const result: Prices = {};
    for (const match of selected) {
      const p = batch?.prices[match.id];
      if (!p || !upcoming(match)) continue;
      const age = Date.now() - Date.parse(p.observedAt);
      if (age >= 0 && age < 6 * 3600000) result[match.id] = p;
    }
    return result;
  };
  let batch = await read();
  if (batch && batch.until > Date.now()) return filter(batch);
  if (!(await repo.lock(key))) {
    const existing = filter(batch);
    if (Object.keys(existing).length) return existing;
    throw new BusyError('De Champions League-prijzen worden bijgewerkt.');
  }
  try {
    batch = await read();
    if (batch && batch.until > Date.now()) return filter(batch);
    let prices: Prices;
    try {
      prices = await load(Object.values(snapshot.days).flat().filter(upcoming));
    } catch {
      console.warn('CL Unibet list unavailable');
      await repo.cache(
        key,
        { calendar: snapshot.observedAt, prices: batch?.prices ?? {}, until: Date.now() + 60000 },
        21600,
      );
      return filter(batch);
    }
    const fresh = { calendar: snapshot.observedAt, prices, until: Date.now() + 300000 };
    await repo.cache(key, fresh, 21600);
    return filter(fresh);
  } finally {
    await repo.unlock(key);
  }
}
