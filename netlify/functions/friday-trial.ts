import type { Config } from '@netlify/functions';
import { slotAt } from '../../server/friday/run';
import { token } from '../../server/weekend/run';

export const config: Config = { schedule: '0,10 8,9,10,11,12,13,15,18,19,20,21 * * 2,5,6' };
export default async () => {
  const slot = slotAt(Date.now());
  // Football-Data.co.uk refreshes at 18:00 UTC, so everything but the noon list waits ten
  // minutes. Later slots only matter when
  // Unibet refused an earlier one: a stored list is never replaced.
  const minute = new Date().getUTCMinutes();
  if (!slot || (slot.mode !== 'goals' && minute < 10)) return;
  if (process.env.DEMO_MODE !== 'false' || process.env.FRIDAY_TRIAL === 'false') return;
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!secret) throw Error('Missing Friday trial configuration');
  const response = await fetch(
    new URL(
      '/.netlify/functions/friday-trial-background',
      process.env.URL ?? 'https://matchday-be.netlify.app',
    ),
    {
      method: 'POST',
      headers: { authorization: 'Bearer ' + token(secret, slot.friday, 'friday-' + slot.mode) },
      signal: AbortSignal.timeout(10000),
    },
  );
  if (response.status !== 202) throw Error('Friday trial dispatch failed');
};
