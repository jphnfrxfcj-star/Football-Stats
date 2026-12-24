import type { Config, Context } from '@netlify/functions';
import { storeName } from '../../server/friday/run';
import {
  pushStore,
  sendPush,
  subscriptionKey,
  subscriptionSchema,
  vapidKeys,
  type Post,
  type PushStore,
} from '../../server/push';

export const config: Config = {
  path: '/proef/melding',
  rateLimit: { windowLimit: 20, windowSize: 60, aggregateBy: ['ip', 'domain'] },
};
const headers = { 'Cache-Control': 'private, no-store' };
const limit = 500;

/** GET gives the public key, POST subscribes and confirms, DELETE forgets. */
export async function handle(request: Request, store: PushStore, secret: string, post?: Post) {
  if (request.method === 'GET')
    return Response.json({ key: vapidKeys(secret).publicKey }, { headers });
  if (request.method !== 'POST' && request.method !== 'DELETE')
    return new Response(null, { status: 405, headers });
  const body = subscriptionSchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return new Response(null, { status: 400, headers });
  const key = subscriptionKey(body.data.endpoint);
  if (request.method === 'DELETE') {
    await store.delete(key);
    return new Response(null, { status: 204, headers });
  }
  if ((await store.list()).blobs.length >= limit)
    return new Response(null, { status: 409, headers });
  // The confirmation proves at once that this device can be reached.
  const reached = await sendPush(
    body.data,
    {
      title: 'Matchday',
      body: 'Meldingen staan aan. Je krijgt vrijdag een seintje als de lijst klaarstaat.',
      path: '/weekend',
    },
    secret,
    post,
  ).catch(() => false);
  if (!reached) return new Response(null, { status: 502, headers });
  await store.setJSON(key, body.data);
  return new Response(null, { status: 204, headers });
}

export default (request: Request, context: Context) => {
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!secret || process.env.DEMO_MODE !== 'false')
    return new Response(null, { status: 404, headers });
  return handle(request, pushStore(storeName(context.deploy.context)), secret);
};
