import type { Config } from '@netlify/functions';
import { token, windowAt } from '../../server/weekend/run';

export const config: Config = { schedule: '0 10,11 * * 2,5' };
export default async () => {
  const slot = windowAt(Date.now());
  if (!slot || process.env.DEMO_MODE !== 'false' || process.env.WEEKEND_SHADOW === 'false') return;
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!secret) throw Error('Missing weekend configuration');
  const response = await fetch(
    new URL(
      '/.netlify/functions/weekend-shadow-background',
      process.env.URL ?? 'https://matchday-be.netlify.app',
    ),
    {
      method: 'POST',
      headers: { authorization: 'Bearer ' + token(secret, slot.friday, slot.mode) },
      signal: AbortSignal.timeout(10000),
    },
  );
  if (response.status !== 202) throw Error('Weekend dispatch failed');
};
