import type { Config, Context } from '@netlify/functions';
import { getStore } from '@netlify/blobs';
import { createHash, randomUUID } from 'node:crypto';
import { z } from 'zod';
import { betSides, matchKey, maxLegs, type Bet } from '../../src/domain/bets';
import { ownLeagues } from '../../src/domain/fridayReport';
import { settleBets } from '../../server/friday/bets';
import { dailyStore, type DailyRecord } from '../../server/friday/daily';
import { seasonFiles, storeName } from '../../server/friday/run';

// Same anonymous code as the judgements: no account, no name, no bookmaker login.
export const config: Config = {
  path: '/proef/bets',
  rateLimit: { windowLimit: 60, windowSize: 60, aggregateBy: ['ip', 'domain'] },
};
const name = z.string().min(1).max(40);
const input = z.object({
  stake: z.number().positive().max(100000).nullable(),
  legs: z
    .array(
      z.object({
        league: z.string().refine((l) => ownLeagues.includes(l)),
        home: name,
        away: name,
        kickoff: z.string().datetime(),
        side: z.enum(betSides),
        odd: z.number().gt(1).max(1000),
      }),
    )
    .min(1)
    .max(maxLegs)
    .refine((legs) => new Set(legs.map(matchKey)).size === legs.length),
});
type Store = Pick<ReturnType<typeof getStore>, 'getWithMetadata' | 'setJSON'>;
type Settle = (bets: Bet[], now: number) => Promise<boolean>;
const headers = { 'Cache-Control': 'private, no-store' };
const limit = 2000;

export async function handle(request: Request, own: Store, settle: Settle, now = Date.now()) {
  const code = z.string().uuid().safeParse(request.headers.get('x-proef-code'));
  if (!code.success) return new Response(null, { status: 400, headers });
  const key = createHash('sha256').update(code.data.toLowerCase()).digest('hex');
  const update = async (change: (bets: Bet[]) => Bet[] | null) => {
    for (let attempt = 0; attempt < 4; attempt++) {
      const old = await own.getWithMetadata(key, { type: 'json' });
      const next = change((old?.data as Bet[] | undefined) ?? []);
      if (!next) return new Response(null, { status: 409, headers });
      const saved = await own.setJSON(
        key,
        next,
        old?.etag ? { onlyIfMatch: old.etag } : { onlyIfNew: true },
      );
      if (saved.modified) return Response.json(next, { headers });
    }
    return new Response(null, { status: 503, headers });
  };

  if (request.method === 'GET') {
    const old = await own.getWithMetadata(key, { type: 'json' });
    const bets = (old?.data as Bet[] | undefined) ?? [];
    try {
      // A lost race only means that the next visit settles again.
      if (await settle(bets, now)) await own.setJSON(key, bets, { onlyIfMatch: old!.etag! });
    } catch (error) {
      console.warn('Bets not settled', error instanceof Error ? error.message : 'unknown');
    }
    return Response.json(bets, { headers });
  }
  if (request.method === 'DELETE') {
    const id = new URL(request.url).searchParams.get('id');
    return update((bets) => bets.filter((b) => b.id !== id));
  }
  if (request.method !== 'POST') return new Response(null, { status: 405, headers });
  const body = input.safeParse(await request.json().catch(() => null));
  if (!body.success) return new Response(null, { status: 400, headers });
  // The server clock decides: a bet is noted before the first kickoff or not at all.
  if (body.data.legs.some((l) => Date.parse(l.kickoff) <= now))
    return new Response(null, { status: 409, headers });
  const bet: Bet = { id: randomUUID(), at: new Date(now).toISOString(), ...body.data };
  return update((bets) => (bets.length < limit ? [...bets, bet] : null));
}

export default (request: Request, context: Context) => {
  const store = context.deploy.context;
  const daily = dailyStore(store);
  return handle(
    request,
    getStore({ name: storeName(store) + '-bets', consistency: 'strong' }),
    (bets, now) =>
      settleBets(
        bets,
        now,
        seasonFiles,
        async (day) => (await daily.get(day, { type: 'json' })) as DailyRecord | null,
      ),
  );
};
