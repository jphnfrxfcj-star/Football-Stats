import { getStore } from '@netlify/blobs';
import { createECDH, createHash, createHmac } from 'node:crypto';
import { generateRequestDetails } from 'web-push';
import { z } from 'zod';

const pushHosts = [
  /^fcm\.googleapis\.com$/,
  /(^|\.)push\.apple\.com$/,
  /^updates\.push\.services\.mozilla\.com$/,
  /(^|\.)notify\.windows\.com$/,
];
/** Only the push services of the browsers themselves: the server never calls another address. */
export const subscriptionSchema = z.object({
  endpoint: z
    .string()
    .max(1000)
    .refine((value) => {
      if (!URL.canParse(value)) return false;
      const url = new URL(value);
      return url.protocol === 'https:' && !url.port && pushHosts.some((h) => h.test(url.hostname));
    }),
  keys: z.object({
    p256dh: z.string().regex(/^[\w-]{80,100}={0,2}$/),
    auth: z.string().regex(/^[\w-]{16,40}={0,2}$/),
  }),
});
export type PushSubscriptionData = z.infer<typeof subscriptionSchema>;
export type Message = { title: string; body: string; path: string };
export type PushStore = Pick<ReturnType<typeof getStore>, 'get' | 'setJSON' | 'delete' | 'list'>;

/**
 * The key pair that identifies this app to the push services, derived from the existing
 * server secret like the other internal tokens. A new secret means subscribing again.
 */
export function vapidKeys(secret: string) {
  const pair = createECDH('prime256v1');
  pair.setPrivateKey(createHmac('sha256', secret).update('matchday-push-v1').digest());
  return {
    publicKey: pair.getPublicKey('base64url'),
    // Node drops leading zeros; the push services expect exactly 32 bytes.
    privateKey: Buffer.concat([Buffer.alloc(32), pair.getPrivateKey()])
      .subarray(-32)
      .toString('base64url'),
  };
}
export const pushStore = (name: string): PushStore =>
  getStore({ name: name + '-push', consistency: 'strong' });
export const subscriptionKey = (endpoint: string) =>
  createHash('sha256').update(endpoint).digest('hex');

export type Post = (url: string, init: RequestInit) => Promise<{ status: number }>;
/** True when delivered to the push service, false when the subscription no longer exists. */
export async function sendPush(
  subscription: PushSubscriptionData,
  message: Message,
  secret: string,
  post: Post = fetch,
): Promise<boolean> {
  const { endpoint, method, headers, body } = generateRequestDetails(
    subscription,
    JSON.stringify(message),
    {
      vapidDetails: { subject: 'https://matchday-be.netlify.app', ...vapidKeys(secret) },
      // After half a day the list is no longer news.
      TTL: 12 * 3600,
      urgency: 'normal',
    },
  );
  const { 'Content-Length': _, ...rest } = headers;
  const response = await post(endpoint, {
    method,
    headers: Object.fromEntries(Object.entries(rest).map(([k, v]) => [k, String(v)])),
    body: new Uint8Array(body),
    redirect: 'error',
    signal: AbortSignal.timeout(10000),
  });
  if (response.status === 404 || response.status === 410) return false;
  if (response.status >= 300) throw new Error('push-' + response.status);
  return true;
}

/** Sends to every subscription and forgets the ones that no longer exist. */
export async function notifyAll(store: PushStore, message: Message, secret: string, post?: Post) {
  const { blobs } = await store.list();
  let sent = 0;
  for (const { key } of blobs) {
    try {
      const subscription = subscriptionSchema.safeParse(await store.get(key, { type: 'json' }));
      if (subscription.success && (await sendPush(subscription.data, message, secret, post)))
        sent++;
      else await store.delete(key);
    } catch (error) {
      console.warn('Push not sent', error instanceof Error ? error.message : 'unknown');
    }
  }
  console.log('Push sent', sent, 'of', blobs.length);
}
