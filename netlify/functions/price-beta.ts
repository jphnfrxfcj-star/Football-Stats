import type { Config, Context } from '@netlify/functions';
import { getStore } from '@netlify/blobs';
import type { PriceBeta, PriceBetaResponse } from '../../src/domain/priceBeta';
import { betaFresh, betaKey, startKey } from '../../server/friday/beta';
import { storeName } from '../../server/friday/run';
import { token } from '../../server/weekend/run';

export const config: Config = {
  path: '/proef/slotprijs',
  rateLimit: { windowLimit: 60, windowSize: 60, aggregateBy: ['ip', 'domain'] },
};
type Store = Pick<ReturnType<typeof getStore>, 'get' | 'getWithMetadata' | 'setJSON'>;
const pause = 5 * 60000;

/** Returns the last calculation and starts at most one new one per five minutes. */
export async function handle(
  store: Store,
  start: () => Promise<boolean>,
  now = Date.now(),
  /** The match page only needs the chances, which change twice a week. */
  chancesOnly = false,
): Promise<PriceBetaResponse> {
  const data = (await store.get(betaKey, { type: 'json' })) as PriceBeta | null;
  const last = await store.getWithMetadata(startKey, { type: 'json' });
  const { at = 0, refused = false } =
    (last?.data as { at: number; refused?: boolean } | undefined) ?? {};
  const age = data ? now - Date.parse(data.checkedAt) : Infinity;
  // An empty list, or one without Unibet prices, is checked again sooner.
  const complete = data?.matches.some((m) => m.outcomes.some((o) => o.odd !== null));
  if (age < (chancesOnly ? 3 * 3600000 : complete ? betaFresh : pause))
    return { busy: false, data, refused };
  if (now - at < pause)
    // A finished run is newer than its start; a failed one waits for the pause to end.
    return { busy: !refused && (!data || Date.parse(data.checkedAt) < at), data, refused };
  const claimed = await store.setJSON(
    startKey,
    { at: now },
    last?.etag ? { onlyIfMatch: last.etag } : { onlyIfNew: true },
  );
  return { busy: !claimed.modified || (await start()), data };
}

export default async (request: Request, context: Context) => {
  if (request.method !== 'GET') return new Response(null, { status: 405 });
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  const start = async () => {
    if (process.env.DEMO_MODE !== 'false' || !secret) return false;
    // The permalink of this deploy, so a preview runs its own code.
    const response = await fetch(
      `https://${context.deploy.id}--${context.site.name ?? 'matchday-be'}.netlify.app/.netlify/functions/price-beta-background`,
      {
        method: 'POST',
        headers: {
          authorization:
            'Bearer ' + token(secret, new Date().toISOString().slice(0, 10), 'price-beta'),
        },
        signal: AbortSignal.timeout(8000),
      },
    ).catch(() => null);
    return response?.status === 202;
  };
  const store = getStore({ name: storeName(context.deploy.context), consistency: 'strong' });
  const chancesOnly = new URL(request.url).searchParams.get('voor') === 'analyse';
  return Response.json(await handle(store, start, Date.now(), chancesOnly), {
    headers: { 'Cache-Control': 'private, no-store' },
  });
};
