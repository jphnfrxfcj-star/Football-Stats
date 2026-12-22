import type { Config, Context } from '@netlify/functions';
import { getStore } from '@netlify/blobs';
import { createHash } from 'node:crypto';
import { z } from 'zod';
import { verdicts, type Judgements } from '../../src/domain/fridayReport';
import { storeName, type GoalsRecord } from '../../server/friday/run';
import { forJudgement } from './friday-report';

// Anonymous: a random code from the browser is the only link to a set of judgements.
export const config: Config = {
  path: '/proef/oordeel',
  rateLimit: { windowLimit: 90, windowSize: 60, aggregateBy: ['ip', 'domain'] },
};
const input = z.object({
  friday: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  id: z.string().regex(/^\d{1,15}$/),
  verdict: z.enum(verdicts).nullable(),
});
type Store = Pick<ReturnType<typeof getStore>, 'get' | 'getWithMetadata' | 'setJSON'>;
const headers = { 'Cache-Control': 'private, no-store' };

export async function handle(request: Request, trial: Store, own: Store, now = Date.now()) {
  const code = z.string().uuid().safeParse(request.headers.get('x-proef-code'));
  if (!code.success) return new Response(null, { status: 400, headers });
  const key = createHash('sha256').update(code.data.toLowerCase()).digest('hex');
  if (request.method === 'GET')
    return Response.json((await own.get(key, { type: 'json' })) ?? {}, { headers });
  if (request.method !== 'POST') return new Response(null, { status: 405, headers });
  const body = input.safeParse(await request.json().catch(() => null));
  if (!body.success) return new Response(null, { status: 400, headers });
  const { friday, id, verdict } = body.data;
  const record = (await trial.get(friday + '/goals', { type: 'json' })) as GoalsRecord | null;
  const match = record?.rows.find((r) => r.id === id && forJudgement(r));
  if (!match) return new Response(null, { status: 404, headers });
  // The server clock decides; a judgement can never change after kickoff.
  if (Date.parse(match.kickoff) <= now) return new Response(null, { status: 409, headers });
  for (let attempt = 0; attempt < 4; attempt++) {
    const old = await own.getWithMetadata(key, { type: 'json' });
    const all: Judgements = (old?.data as Judgements) ?? {};
    const week = { ...all[friday] };
    if (verdict) week[id] = { v: verdict, at: new Date(now).toISOString() };
    else delete week[id];
    const next = { ...all, [friday]: week };
    const saved = await own.setJSON(
      key,
      next,
      old?.etag ? { onlyIfMatch: old.etag } : { onlyIfNew: true },
    );
    if (saved.modified) return Response.json(next, { headers });
  }
  return new Response(null, { status: 503, headers });
}

export default (request: Request, context: Context) => {
  const name = storeName(context.deploy.context);
  return handle(
    request,
    getStore({ name, consistency: 'strong' }),
    getStore({ name: name + '-oordeel', consistency: 'strong' }),
  );
};
