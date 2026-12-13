import type { Config } from '@netlify/functions';
import { shadowToken } from '../../server/model-v2/run';
/** Every 15 minutes, so each kickoff passes through its ±15-minute window at least once. */
export const config: Config = { schedule: '*/15 * * * *' };
export default async () => {
  if (process.env.DEMO_MODE !== 'false' || process.env.MODEL_V2_SHADOW === 'false') return;
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!secret) throw new Error('Server configuration missing for Model 2.0');
  const url = new URL(
    '/.netlify/functions/model-v2-shadow-background',
    process.env.URL ?? 'https://matchday-be.netlify.app',
  );
  const response = await fetch(url, {
    method: 'POST',
    headers: { authorization: `Bearer ${shadowToken(secret)}` },
    signal: AbortSignal.timeout(10000),
  });
  if (response.status !== 202) throw new Error(`Model 2.0 dispatch failed (${response.status})`);
};
