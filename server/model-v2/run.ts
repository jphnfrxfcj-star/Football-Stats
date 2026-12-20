import { registerM3 } from '../m3/register';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { serverConfig } from '../config';
import { Repository } from '../repositories/supabase';
import { FootballService } from '../service';
import { MultiLeagueProvider } from '../providers/multi-league';
import { ResilientFootballProvider } from '../providers/resilient-football';
import { orgSeasonReader } from '../providers/football-data-org';
import {
  downloadSource,
  FreeFootballProvider,
  type SourceReader,
} from '../providers/free-football';
import { unibetMatchOdds } from '../providers/unibet';
import { runShadow } from './shadow';
import { supabaseShadowStore } from './supabase-store';

export function shadowToken(secret: string) {
  return createHmac('sha256', secret).update('matchday:model-v2-shadow:v1').digest('hex');
}
export function validShadowToken(header: string | null, secret: string) {
  if (!secret || !header?.startsWith('Bearer ')) return false;
  const supplied = Buffer.from(header.replace(/^Bearer /, '')),
    expected = Buffer.from(shadowToken(secret));
  return supplied.length === expected.length && timingSafeEqual(supplied, expected);
}

/** One parallel registration run with the same sources and caches as the live app. */
export async function runModelV2Shadow() {
  const config = serverConfig();
  if (config.provider !== 'free-football') throw new Error('Model 2.0 requires the free provider');
  const repo = new Repository(config.supabaseUrl, config.supabaseKey);
  const lock = 'model-v2:shadow:v1';
  if (!(await repo.lock(lock))) return { skipped: true };
  try {
    let service: FootballService;
    const read: SourceReader = (url, ttl) =>
      service.cached(`free-football:source:v1:${url}`, ttl, () => downloadSource(url));
    const org = orgSeasonReader(
      config.season,
      process.env.FOOTBALL_DATA_ORG_KEY?.trim(),
      (key, ttl, load) => service.cached(key, ttl, load),
      () => repo.rateLimit('provider:football-data-org', 9, 60),
    );
    service = new FootballService(
      new ResilientFootballProvider(
        config.season,
        new MultiLeagueProvider(config.season, read, org),
        repo,
        read,
        (key, ttl, load) => service.cached(key, ttl, load),
        process.env.FOOTBALL_DATA_ORG_KEY?.trim(),
      ),
      repo,
    );
    return await runShadow(
      {
        fixtures: (date) => service.fixtures(date),
        history: (division, from) =>
          new FreeFootballProvider(config.season, read, division, org).modelHistory(from),
        prices: async (fixture) => (await unibetMatchOdds(service, fixture)).quotes,
      },
      supabaseShadowStore(repo.db),
      Date.now(),
      process.env.M3_SHADOW === 'false' ? undefined : registerM3,
    );
  } finally {
    await repo.unlock(lock);
  }
}
