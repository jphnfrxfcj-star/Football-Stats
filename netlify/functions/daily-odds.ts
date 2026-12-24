import type { Config } from '@netlify/functions';
import { token } from '../../server/weekend/run';

// Once a day; the later moments only matter when Unibet refused an earlier one.
export const config: Config = { schedule: '20 6,8,10,13 * * *' };
export default async () => {
  if (process.env.DEMO_MODE !== 'false' || process.env.DAILY_ODDS === 'false') return;
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!secret) throw Error('Missing daily odds configuration');
  const day = new Date().toISOString().slice(0, 10);
  const response = await fetch(
    new URL(
      '/.netlify/functions/daily-odds-background',
      process.env.URL ?? 'https://matchday-be.netlify.app',
    ),
    {
      method: 'POST',
      headers: { authorization: 'Bearer ' + token(secret, day, 'daily-odds') },
      signal: AbortSignal.timeout(10000),
    },
  );
  if (response.status !== 202) throw Error('Daily odds dispatch failed');
};
