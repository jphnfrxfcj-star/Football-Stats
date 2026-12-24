import type { Context } from '@netlify/functions';
import { runBeta } from '../../server/friday/beta';
import { token, valid } from '../../server/weekend/run';

export default async (request: Request, context: Context) => {
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!secret || request.method !== 'POST' || process.env.DEMO_MODE !== 'false') return;
  const day = new Date().toISOString().slice(0, 10);
  if (!valid(request.headers.get('authorization'), token(secret, day, 'price-beta'))) return;
  await runBeta(context.deploy.context);
};
