import type { Context } from '@netlify/functions';
import { getStore } from '@netlify/blobs';
import { ownLeagues, type FridayWeek, type PricePick } from '../../src/domain/fridayReport';
import {
  storeName,
  type GoalsRecord,
  type PriceRecord,
  type Results,
} from '../../server/friday/run';

export const forJudgement = (row: { league: string; over: number }) =>
  ownLeagues.includes(row.league) && row.over >= 1.15 && row.over <= 1.4;

function pricePicks(record: PriceRecord | null, results: Results | null): PricePick[] | null {
  if (!record) return null;
  return record.picks.map((index) => {
    const r = record.rows[index];
    const match = results?.matches[r.id];
    const [x, y] = match?.goals ?? [0, 0];
    const won = {
      H: x > y,
      D: x === y,
      A: x < y,
      '>2.5': x + y > 2.5,
      '<2.5': x + y < 2.5,
    }[r.side];
    const closing = match?.closing[r.side];
    return {
      id: r.id,
      league: r.league,
      home: r.names[0],
      away: r.names[1],
      kickoff: r.kickoff,
      side: r.side,
      odd: r.odd,
      p: r.p,
      hit: match ? !!won : null,
      value: closing === undefined ? null : closing * r.odd - 1,
    };
  });
}

export async function readFridays(store: Pick<ReturnType<typeof getStore>, 'list' | 'get'>) {
  const keys = new Set((await store.list()).blobs.map((b) => b.key));
  const days = [
    ...new Set(
      [...keys]
        .filter((k) => /^\d{4}-\d{2}-\d{2}\/(goals|prices|prices2|bet365)$/.test(k))
        .map((k) => k.slice(0, 10)),
    ),
  ].sort();
  const read = async <T>(key: string) =>
    keys.has(key) ? ((await store.get(key, { type: 'json' })) as T | null) : null;
  const weeks: FridayWeek[] = [];
  for (let i = 0; i < days.length; i += 6)
    weeks.push(
      ...(await Promise.all(
        days.slice(i, i + 6).map(async (friday) => {
          const [goals, prices, prices2, bet365, results] = await Promise.all([
            read<GoalsRecord>(friday + '/goals'),
            read<PriceRecord>(friday + '/prices'),
            read<PriceRecord>(friday + '/prices2'),
            read<PriceRecord>(friday + '/bet365'),
            read<Results>(friday + '/results'),
          ]);
          const total = (id: string) => {
            const g = results?.matches[id]?.goals;
            return g ? g[0] + g[1] : null;
          };
          return {
            friday,
            goals:
              goals?.rows
                .filter((r) => r.pick || forJudgement(r))
                .map((r) => ({
                  id: r.id,
                  league: r.league,
                  home: r.names[0],
                  away: r.names[1],
                  kickoff: r.kickoff,
                  odd: r.over,
                  market: r.market,
                  pick: r.pick,
                  judge: forJudgement(r),
                  hit: total(r.id) === null ? null : total(r.id)! >= 2,
                })) ?? null,
            prices: pricePicks(prices, results),
            prices2: pricePicks(prices2, results),
            bet365: pricePicks(bet365, results),
          };
        }),
      )),
    );
  return weeks;
}

export default async (request: Request, context: Context) => {
  if (request.method !== 'GET') return new Response(null, { status: 405 });
  const store = getStore({ name: storeName(context.deploy.context), consistency: 'strong' });
  return Response.json(await readFridays(store), {
    headers: {
      'Cache-Control': 'public, max-age=60',
      'Netlify-CDN-Cache-Control': 'public, s-maxage=300',
    },
  });
};
