import {
  createDecipheriv,
  createECDH,
  createPublicKey,
  hkdfSync,
  randomBytes,
  verify,
} from 'node:crypto';
import { expect, it } from 'vitest';
import { handle } from '../netlify/functions/push';
import { notifyAll, subscriptionKey, subscriptionSchema, vapidKeys } from '../server/push';

const secret = 'test-secret';
/** A browser with its own keys, able to read what the push service would deliver. */
function browser(endpoint = 'https://web.push.apple.com/abc') {
  const pair = createECDH('prime256v1');
  const own = pair.generateKeys();
  const auth = randomBytes(16);
  return {
    subscription: {
      endpoint,
      keys: { p256dh: own.toString('base64url'), auth: auth.toString('base64url') },
    },
    // RFC 8291 (aes128gcm)
    read(body: Buffer) {
      const salt = body.subarray(0, 16);
      const server = body.subarray(21, 21 + body[20]);
      const data = body.subarray(21 + body[20]);
      const info = Buffer.concat([Buffer.from('WebPush: info\0'), own, server]);
      const key = Buffer.from(hkdfSync('sha256', pair.computeSecret(server), auth, info, 32));
      const derive = (name: string, size: number) =>
        Buffer.from(hkdfSync('sha256', key, salt, `Content-Encoding: ${name}\0`, size));
      const cipher = createDecipheriv('aes-128-gcm', derive('aes128gcm', 16), derive('nonce', 12));
      cipher.setAuthTag(data.subarray(-16));
      const text = Buffer.concat([cipher.update(data.subarray(0, -16)), cipher.final()]);
      return JSON.parse(text.subarray(0, text.lastIndexOf(2)).toString());
    },
  };
}
function memory() {
  const data = new Map<string, unknown>();
  return {
    data,
    get: async (key: string) => data.get(key) ?? null,
    list: async () => ({ blobs: [...data.keys()].map((key) => ({ key })) }),
    delete: async (key: string) => void data.delete(key),
    setJSON: async (key: string, value: unknown) => (data.set(key, value), { modified: true }),
  };
}
const request = (method: string, body?: object) =>
  new Request('https://x/proef/melding', {
    method,
    ...(body ? { body: JSON.stringify(body) } : {}),
  });

it('derives a stable key pair of the right size from the server secret', () => {
  for (let i = 0; i < 600; i++)
    expect(Buffer.from(vapidKeys('s' + i).privateKey, 'base64url')).toHaveLength(32);
  expect(vapidKeys(secret)).toEqual(vapidKeys(secret));
  expect(vapidKeys(secret).publicKey).not.toBe(vapidKeys('x').publicKey);
  expect(JSON.stringify(vapidKeys(secret))).not.toContain(secret);
});
it('only accepts the push services of browsers', () => {
  const { subscription } = browser();
  const ok = (endpoint: string) =>
    subscriptionSchema.safeParse({ ...subscription, endpoint }).success;
  expect(ok('https://fcm.googleapis.com/fcm/send/x')).toBe(true);
  expect(ok('https://updates.push.services.mozilla.com/wpush/v2/x')).toBe(true);
  for (const bad of [
    'http://web.push.apple.com/x',
    'https://web.push.apple.com:8443/x',
    'https://push.apple.com.example.com/x',
    'https://evilpush.apple.com.nl/x',
    'https://localhost/x',
    'https://169.254.169.254/x',
  ])
    expect(ok(bad), bad).toBe(false);
});
it('confirms a subscription with a readable, signed message and forgets it on request', async () => {
  const store = memory();
  const phone = browser();
  const sent: { url: string; init: RequestInit }[] = [];
  const post = async (url: string, init: RequestInit) => (
    sent.push({ url, init }),
    { status: 201 }
  );
  const { key } = await (await handle(request('GET'), store as never, secret, post)).json();
  expect(key).toBe(vapidKeys(secret).publicKey);
  expect(
    (await handle(request('POST', { endpoint: 'x' }), store as never, secret, post)).status,
  ).toBe(400);
  expect(
    (await handle(request('POST', phone.subscription), store as never, secret, post)).status,
  ).toBe(204);
  expect(phone.read(Buffer.from(sent[0].init.body as Uint8Array))).toMatchObject({
    title: 'Matchday',
    path: '/weekend',
  });
  const authorization = new Headers(sent[0].init.headers).get('authorization')!;
  const [, token] = /t=([^,]+)/.exec(authorization)!;
  const [head, claims, signature] = token.split('.');
  const point = Buffer.from(key, 'base64url');
  const publicKey = createPublicKey({
    format: 'jwk',
    key: {
      kty: 'EC',
      crv: 'P-256',
      x: point.subarray(1, 33).toString('base64url'),
      y: point.subarray(33).toString('base64url'),
    },
  });
  expect(
    verify(
      'sha256',
      Buffer.from(`${head}.${claims}`),
      { key: publicKey, dsaEncoding: 'ieee-p1363' },
      Buffer.from(signature, 'base64url'),
    ),
  ).toBe(true);
  expect(JSON.parse(Buffer.from(claims, 'base64url').toString()).aud).toBe(
    'https://web.push.apple.com',
  );
  expect([...store.data.keys()]).toEqual([subscriptionKey(phone.subscription.endpoint)]);
  await handle(request('DELETE', phone.subscription), store as never, secret, post);
  expect(store.data.size).toBe(0);
});
it('does not store a device that cannot be reached', async () => {
  const store = memory();
  const reply = await handle(
    request('POST', browser().subscription),
    store as never,
    secret,
    async () => ({
      status: 403,
    }),
  );
  expect(reply.status).toBe(502);
  expect(store.data.size).toBe(0);
});
it('reaches the other devices when one is gone or fails', async () => {
  const store = memory();
  const phones = ['gone', 'broken', 'fine'].map((name) =>
    browser('https://web.push.apple.com/' + name),
  );
  for (const { subscription } of phones)
    store.data.set(subscriptionKey(subscription.endpoint), subscription);
  const reached: string[] = [];
  await notifyAll(store as never, { title: 'x', body: 'y', path: '/' }, secret, async (url) => {
    reached.push(url.split('/').at(-1)!);
    return { status: url.endsWith('gone') ? 410 : url.endsWith('broken') ? 500 : 201 };
  });
  expect(reached).toHaveLength(3);
  expect(store.data.size).toBe(2);
  expect(store.data.has(subscriptionKey('https://web.push.apple.com/gone'))).toBe(false);
});
