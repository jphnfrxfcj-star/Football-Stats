import type { Config, Context } from '@netlify/functions';
import { runFriday, slotAt } from '../../server/friday/run';
import { token, valid } from '../../server/weekend/run';

// Unibet België often refuses the default American region for hours.
export const config: Config = { region: 'fra' };

export default async (request: Request, context: Context) => {
  const slot = slotAt(Date.now());
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (
    !slot ||
    !secret ||
    request.method !== 'POST' ||
    process.env.DEMO_MODE !== 'false' ||
    process.env.FRIDAY_TRIAL === 'false' ||
    !valid(request.headers.get('authorization'), token(secret, slot.friday, 'friday-' + slot.mode))
  )
    return;
  await runFriday(slot, context.deploy.context);
};
