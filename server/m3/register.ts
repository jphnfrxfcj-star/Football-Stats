import { qualityRegistration } from './quality';
import type { Fixture } from '../../src/domain/models';
import { dueForRegistration } from '../model-v2/shadow';
import { predictM3 } from './predict';
import { M3_VERSION, M3_END } from './version';

export function registerM3(
  history: Fixture[],
  target: Fixture,
  clock = Date.now,
): Record<string, number | string | null> {
  const now = clock();
  if (Date.parse(target.kickoff) >= M3_END || !dueForRegistration(target, now)) return {};
  const at = new Date(now).toISOString();
  try {
    const pair = predictM3(history, target, at);
    const extra =
      process.env.M3_QUALITY_SHADOW === 'false'
        ? {}
        : qualityRegistration(history, target, at, pair.m3_blend);
    return dueForRegistration(target, clock()) ? { ...pair, ...extra } : {};
  } catch {
    // Preserve the main registration even if the experimental calculation fails.
    return {
      m3_version: M3_VERSION,
      m3_registered_at: at,
      m3_reason: 'calculation-error',
      m3_weighted: null,
      m3_blend: null,
    };
  }
}
