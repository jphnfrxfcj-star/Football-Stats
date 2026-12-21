import type { Context } from '@netlify/functions';
import { runWeekend, token, valid, windowAt } from '../../server/weekend/run';
export default async (request: Request, context: Context) => {
  const slot = windowAt(Date.now());
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (
    !slot ||
    !secret ||
    request.method !== 'POST' ||
    process.env.DEMO_MODE !== 'false' ||
    process.env.WEEKEND_SHADOW === 'false' ||
    !valid(request.headers.get('authorization'), token(secret, slot.friday, slot.mode))
  )
    return;
  await runWeekend(slot, context.deploy.context);
};
