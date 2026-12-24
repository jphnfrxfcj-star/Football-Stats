import type { Context } from '@netlify/functions';
import { dailyStore, runDaily } from '../../server/friday/daily';
import { weekendEvents } from '../../server/friday/unibet';
import { token, valid } from '../../server/weekend/run';

export default async (request: Request, context: Context) => {
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (
    !secret ||
    request.method !== 'POST' ||
    process.env.DEMO_MODE !== 'false' ||
    process.env.DAILY_ODDS === 'false'
  )
    return;
  const day = new Date().toISOString().slice(0, 10);
  if (!valid(request.headers.get('authorization'), token(secret, day, 'daily-odds'))) return;
  await runDaily(dailyStore(context.deploy.context), weekendEvents);
};
