import { MemoryCache } from './memory-cache';
import { preserveResult } from './preserve-result';
import { databaseFetch, rollbackCodes } from './database-fetch';
import { afterResponse, requestAdmitted } from '../request-scope';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { ServiceError } from '../errors';
import type { Fixture, League, ProviderRef, Team } from '../../src/domain/models';
// Group only independent operations. Wait for every started query even on failure:
// callers release their cache lock as soon as saveFixtures settles.
type BatchJob = () => Promise<void>;
async function runFixtureBatch(jobs: BatchJob[]) {
  const limit = 5;
  for (let i = 0; i < jobs.length; i += limit) {
    const results = await Promise.allSettled(jobs.slice(i, i + limit).map((run) => run()));
    for (const result of results) if (result.status === 'rejected') throw result.reason;
  }
}

type StoredCopy = { data: unknown; expires_at: string };
type SharedRead = { keys: string[]; copies: Promise<Map<string, StoredCopy>> };
export class Repository {
  readonly db: SupabaseClient;
  private memory = new MemoryCache();
  /** What a background task asked from the database, for its log line. */
  readonly traffic = { requests: 0, bytes: 0 };
  constructor(
    url: string,
    key: string,
    private readonly preparing = false,
  ) {
    this.db = createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false },
      db: { retry: false },
      global: { fetch: databaseFetch(preparing ? this.measured : undefined) },
    });
  }
  private measured: typeof fetch = async (input, init) => {
    const response = await fetch(input, init);
    const body = await response.arrayBuffer();
    this.traffic.requests++;
    this.traffic.bytes += body.byteLength;
    return new Response([204, 205, 304].includes(response.status) ? null : body, response);
  };
  private assert(error: { message: string; code?: string } | null) {
    if (!error) return;
    const code = error.code ?? '';
    if (
      ['PGRST301', 'PGRST302', 'PGRST303', '42501', '28P01'].includes(code) ||
      /invalid api key|invalid jwt/i.test(error.message)
    )
      throw new ServiceError(
        'SUPABASE_AUTH_FAILED',
        'Supabase weigert de serversleutel of databasepermissies. Controleer SUPABASE_SERVICE_ROLE_KEY in Netlify Functions.',
      );
    if (['PGRST202', 'PGRST205', '42P01', '42883'].includes(code))
      throw new ServiceError(
        'SUPABASE_SCHEMA_MISSING',
        'Een Supabase-tabel of databasefunctie ontbreekt. Voer de volledige database-migratie uit.',
      );
    if (
      code === 'GATEWAY_CLOCK_SKEW' ||
      rollbackCodes.has(code) ||
      /fetch failed|network|timeout|timed out|aborterror/i.test(error.message)
    )
      throw new ServiceError(
        'SUPABASE_TEMPORARY_UNAVAILABLE',
        'De database is tijdelijk bezet of niet bereikbaar. Probeer het over enkele seconden opnieuw.',
      );
    throw new ServiceError(
      'SUPABASE_REQUEST_FAILED',
      'Het ophalen of opslaan van de gegevens is niet gelukt. Probeer het opnieuw.',
    );
  }
  // The five-minute worker must not skip a refresh because an entry has a few
  // seconds left. Apply a shorter read window only in its private repository.
  // Visitor expiry and stored observation times stay untouched, even on failure.
  private readExpiry(key: string, expires: number) {
    if (!this.preparing) return expires;
    // This source can take seconds; renewed in time, no visitor has to wait for it.
    if (key.startsWith('football-data-org:v1:')) return expires - 330000;
    return /^odds:unibet-be:(list|event):/.test(key) && !key.endsWith(':last-good')
      ? expires - 255000
      : expires;
  }
  /** Prime existing provider entries in one read. Misses still require a locked recheck. */
  async preloadProviderCache(keys: string[]) {
    const pending = [...new Set(keys)].filter(
      (key) => this.memory.get('provider_cache:' + key) === null,
    );
    const missing = new Set<string>();
    for (let i = 0; i < pending.length; i += 40) {
      const batch = pending.slice(i, i + 40);
      const { data, error } = await this.db
        .from('provider_cache')
        .select('cache_key,data,expires_at')
        .in('cache_key', batch)
        .gt('expires_at', new Date().toISOString());
      this.assert(error);
      for (const row of data ?? []) {
        const key = 'provider_cache:' + row.cache_key;
        if (this.memory.get(key) === null)
          this.memory.set(
            key,
            row.data,
            this.readExpiry(row.cache_key, Date.parse(row.expires_at)),
          );
      }
      for (const key of batch)
        if (this.memory.get('provider_cache:' + key) === null) missing.add(key);
    }
    return missing;
  }
  // Check expiry without transferring the full history to the scheduled worker.
  async cacheReadyThrough(keys: string[], until: number) {
    const { data, error } = await this.db
      .from('provider_cache')
      .select('cache_key')
      .in('cache_key', keys)
      .gt('expires_at', new Date(until).toISOString());
    this.assert(error);
    return keys.every((key) => data?.some((row) => row.cache_key === key));
  }
  private reads = new Map<string, SharedRead>();
  /**
   * Copies asked for at the same moment are read with one query. A calculation needs dozens
   * of documents at once, and a server opens a new connection for every parallel query.
   */
  private read(table: string, key: string): Promise<StoredCopy | undefined> {
    let read = this.reads.get(table);
    // Documents are named after their URL, and the address of one query is limited to 8 kB.
    if (!read || read.keys.includes(key) || read.keys.join().length + key.length > 4000) {
      const keys: string[] = [];
      const opened: SharedRead = {
        keys,
        copies: Promise.resolve()
          // After everything that continues in this same turn has asked for its copy.
          .then(() => new Promise<void>((resolve) => process.nextTick(resolve)))
          .then(() => {
            if (this.reads.get(table) === opened) this.reads.delete(table);
            return this.readCopies(table, keys);
          }),
      };
      this.reads.set(table, (read = opened));
    }
    read.keys.push(key);
    return read.copies.then((copies) => copies.get(key));
  }
  private async readCopies(table: string, keys: string[]) {
    const now = new Date().toISOString();
    if (keys.length === 1) {
      const { data, error } = await this.db
        .from(table)
        .select('data,expires_at')
        .eq('cache_key', keys[0])
        .gt('expires_at', now)
        .maybeSingle();
      this.assert(error);
      return new Map<string, StoredCopy>(data ? [[keys[0], data]] : []);
    }
    const { data, error } = await this.db
      .from(table)
      .select('cache_key,data,expires_at')
      .in('cache_key', keys)
      .gt('expires_at', now);
    this.assert(error);
    return new Map<string, StoredCopy>((data ?? []).map((row) => [row.cache_key, row]));
  }
  async cached<T>(key: string, table = 'provider_cache'): Promise<T | null> {
    const localKey = `${table}:${key}`;
    const local = this.memory.get<T>(localKey);
    if (local !== null) return local;
    const data = await this.read(table, key);
    if (!data) return null;
    const expires = this.readExpiry(key, Date.parse(data.expires_at));
    if (expires <= Date.now()) return null;
    this.memory.set(localKey, data.data, expires);
    return data.data as T;
  }
  async cache(key: string, data: unknown, ttl: number, table = 'provider_cache') {
    const localKey = `${table}:${key}`;
    this.memory.delete(localKey);
    const expires = Date.now() + ttl * 1000;
    const { error } = await this.db.from(table).upsert({
      cache_key: key,
      data,
      expires_at: new Date(expires).toISOString(),
    });
    this.assert(error);
    this.memory.set(localKey, data, this.readExpiry(key, expires));
  }
  /** Publish all prepared days in one transaction, including empty schedules. */
  async cachePrograms(entries: { key: string; fixtures: Fixture[] }[], ttl: number) {
    const expires = Date.now() + ttl * 1000;
    const rows = entries.map(({ key, fixtures }) => ({
      cache_key: key,
      data: fixtures,
      expires_at: new Date(expires).toISOString(),
    }));
    const { error } = await this.db.from('provider_cache').upsert(rows);
    this.assert(error);
    for (const row of rows) this.memory.set('provider_cache:' + row.cache_key, row.data, expires);
  }
  async lock(key: string) {
    // Every source request and heavy calculation starts here, so the rate limit does too.
    await requestAdmitted();
    const { data, error } = await this.db.rpc('acquire_sync_lock', { lock_key: key });
    this.assert(error);
    return data === true;
  }
  async extendLock(key: string, seconds: number) {
    const { error } = await this.db
      .from('sync_locks')
      .update({ expires_at: new Date(Date.now() + seconds * 1000).toISOString() })
      .eq('cache_key', key);
    this.assert(error);
  }
  async unlock(key: string) {
    const { error } = await this.db.from('sync_locks').delete().eq('cache_key', key);
    this.assert(error);
  }
  async rateLimit(bucket: string, max = 60, seconds = 60) {
    const { data, error } = await this.db.rpc('check_rate_limit', {
      bucket_key: bucket,
      max_requests: max,
      window_seconds: seconds,
    });
    this.assert(error);
    return data === true;
  }
  async log(resource: string, status: string, provider = 'api-football') {
    const { error } = await this.db
      .from('provider_sync_log')
      .insert({ provider, resource, status });
    this.assert(error);
  }
  async resolve(kind: 'team' | 'league' | 'fixture', refs: ProviderRef[], fallback: string) {
    for (const ref of refs) {
      const { data, error } = await this.db
        .from(`${kind}_provider_ids`)
        .select(`${kind}_id`)
        .eq('provider', ref.provider)
        .eq(`provider_${kind}_id`, ref.externalId)
        .maybeSingle();
      this.assert(error);
      if (data) return String((data as unknown as Record<string, unknown>)[`${kind}_id`]);
    }
    return fallback;
  }
  async mapping(kind: 'team' | 'league' | 'fixture', id: string, refs: ProviderRef[]) {
    for (const ref of refs) {
      const { error } = await this.db.from(`${kind}_provider_ids`).upsert({
        provider: ref.provider,
        [`provider_${kind}_id`]: ref.externalId,
        [`${kind}_id`]: id,
      });
      this.assert(error);
    }
  }
  async entity(kind: 'team' | 'league', value: Team | League) {
    const id = await this.resolve(kind, value.refs, value.id),
      data = { ...value, id };
    const { error } = await this.db.from(`${kind}s`).upsert({
      id,
      name: value.name,
      ...(kind === 'league' ? { country: (value as League).country } : {}),
      data,
    });
    this.assert(error);
    await this.mapping(kind, id, value.refs);
    return data;
  }
  async saveFixture(input: Fixture): Promise<Fixture> {
    const home = (await this.entity('team', input.home)) as Team,
      away = (await this.entity('team', input.away)) as Team,
      league = (await this.entity('league', input.league)) as League;
    const id = await this.resolve('fixture', input.refs, input.id);
    const data = { ...input, id, home, away, league };
    const { error } = await this.db.from('fixtures').upsert({
      id,
      league_id: league.id,
      home_team_id: home.id,
      away_team_id: away.id,
      kickoff: data.kickoff,
      status: data.status,
      data,
      updated_at: new Date().toISOString(),
    });
    this.assert(error);
    await this.mapping('fixture', id, input.refs);
    return data;
  }
  async saveFixtures(inputs: Fixture[]): Promise<Fixture[]> {
    if (!inputs.length) return [];
    // Reading an old snapshot must never make its observation time look fresh.
    const current = inputs.filter((f) => f.availability?.status !== 'stale');
    if (current.length !== inputs.length) {
      const saved = new Map((await this.saveFixtures(current)).map((f) => [f.id, f]));
      return inputs.map((f) => saved.get(f.id) ?? f);
    }
    const maps = new Map<string, string>();
    const lookups: BatchJob[] = [];
    for (const kind of ['team', 'league', 'fixture'] as const) {
      const entities =
        kind === 'team'
          ? inputs.flatMap((f) => [f.home, f.away])
          : kind === 'league'
            ? inputs.map((f) => f.league)
            : inputs;
      const refs = entities.flatMap((e) => e.refs);
      for (const provider of new Set(refs.map((r) => r.provider))) {
        const ids = [
          ...new Set(refs.filter((r) => r.provider === provider).map((r) => r.externalId)),
        ];
        lookups.push(async () => {
          const { data, error } = await this.db
            .from(`${kind}_provider_ids`)
            .select(`provider_${kind}_id,${kind}_id`)
            .eq('provider', provider)
            .in(`provider_${kind}_id`, ids);
          this.assert(error);
          for (const item of data ?? []) {
            const row = item as unknown as Record<string, string>;
            maps.set(`${kind}:${provider}:${row[`provider_${kind}_id`]}`, row[`${kind}_id`]);
          }
        });
      }
    }
    await runFixtureBatch(lookups);
    const canonical = <T extends { id: string; refs: ProviderRef[] }>(
      kind: string,
      entity: T,
    ): T => ({
      ...entity,
      id:
        entity.refs.map((r) => maps.get(`${kind}:${r.provider}:${r.externalId}`)).find(Boolean) ??
        entity.id,
    });
    let fixtures = inputs.map((f) => ({
      ...canonical('fixture', f),
      home: canonical('team', f.home),
      away: canonical('team', f.away),
      league: canonical('league', f.league),
    }));
    const incomplete = fixtures.filter(
      (f) =>
        f.status !== 'finished' ||
        f.homeGoals === null ||
        f.awayGoals === null ||
        !f.statistics ||
        f.halfHomeGoals === null ||
        f.halfAwayGoals === null,
    );
    if (incomplete.length) {
      const { data: stored, error } = await this.db
        .from('fixtures')
        .select('id,data')
        .eq('status', 'finished')
        .in(
          'id',
          incomplete.map((f) => f.id),
        );
      this.assert(error);
      const known = new Map((stored ?? []).map((row) => [row.id, row.data as Fixture]));
      fixtures = fixtures.map((f) => preserveResult(f, known.get(f.id)));
    }
    // The answer is complete here; storing it only matters for later visits.
    await afterResponse('save-fixtures', () => this.storeFixtures(fixtures));
    return fixtures;
  }
  private async storeFixtures(fixtures: Fixture[]) {
    const teams = [
      ...new Map(fixtures.flatMap((f) => [f.home, f.away]).map((t) => [t.id, t])).values(),
    ];
    const leagues = [...new Map(fixtures.map((f) => [f.league.id, f.league])).values()];
    const upsert = async (table: string, rows: Record<string, unknown>[]) => {
      const { error } = await this.db.from(table).upsert(rows);
      this.assert(error);
    };
    // Fixtures reference both parent tables. Only then can their mappings and metrics be saved.
    await runFixtureBatch([
      () =>
        upsert(
          'leagues',
          leagues.map((l) => ({ id: l.id, name: l.name, country: l.country, data: l })),
        ),
      () =>
        upsert(
          'teams',
          teams.map((t) => ({ id: t.id, name: t.name, data: t })),
        ),
    ]);
    await upsert(
      'fixtures',
      fixtures.map((f) => ({
        id: f.id,
        league_id: f.league.id,
        home_team_id: f.home.id,
        away_team_id: f.away.id,
        kickoff: f.kickoff,
        status: f.status,
        data: f,
        updated_at: new Date().toISOString(),
      })),
    );
    const dependents: BatchJob[] = [];
    for (const [kind, entities] of [
      ['league', leagues],
      ['team', teams],
      ['fixture', fixtures],
    ] as const) {
      const rows = [
        ...new Map(
          entities
            .flatMap((e) =>
              e.refs.map((r) => ({
                provider: r.provider,
                [`provider_${kind}_id`]: r.externalId,
                [`${kind}_id`]: e.id,
              })),
            )
            .map((r) => [`${r.provider}:${r[`provider_${kind}_id`]}`, r]),
        ).values(),
      ];
      if (rows.length) dependents.push(() => upsert(`${kind}_provider_ids`, rows));
    }
    // Inline CSV metrics are already fetched; persist them in the normalized per-provider tables.
    const enriched = fixtures.filter((f) => f.statistics && f.provenance?.fields.statistics);
    if (enriched.length) {
      const stats = enriched.map((f) => ({
        fixture_id: f.id,
        provider: f.provenance!.fields.statistics!,
        data: f.statistics,
      }));
      dependents.push(() => upsert('fixture_statistics', stats));
      const teamStats = enriched.flatMap((f) =>
        (['home', 'away'] as const).map((side) => ({
          fixture_id: f.id,
          team_id: f[side].id,
          provider: f.provenance!.fields.statistics!,
          data: f.statistics![side],
        })),
      );
      dependents.push(() => upsert('team_match_stats', teamStats));
    }
    await runFixtureBatch(dependents);
  }
  async withStats(fixtures: Fixture[], provider: string): Promise<Fixture[]> {
    if (!fixtures.length) return [];
    const { data, error } = await this.db
      .from('fixture_statistics')
      .select('fixture_id,data')
      .eq('provider', provider)
      .in(
        'fixture_id',
        fixtures.map((f) => f.id),
      );
    this.assert(error);
    const map = new Map((data ?? []).map((r) => [r.fixture_id, r.data as Fixture['statistics']]));
    return fixtures.map((f) => ({ ...f, statistics: map.get(f.id) ?? f.statistics }));
  }
  async results(ids: string[]) {
    const { data, error } = await this.db.from('fixtures').select('data').in('id', ids);
    this.assert(error);
    return (data ?? []).map((row) => {
      const f = row.data as Fixture;
      return {
        id: f.id,
        home: f.home,
        away: f.away,
        kickoff: f.kickoff,
        status: f.status,
        homeGoals: f.homeGoals,
        awayGoals: f.awayGoals,
        halfHomeGoals: f.halfHomeGoals,
        halfAwayGoals: f.halfAwayGoals,
      };
    });
  }
  async storedSeason(leagueId: string, year: number): Promise<Fixture[]> {
    const { data, error } = await this.db
      .from('fixtures')
      .select('data,updated_at')
      .eq('league_id', leagueId)
      .gte('kickoff', `${year}-07-01T00:00:00Z`)
      .lt('kickoff', `${year + 1}-07-01T00:00:00Z`)
      .gte('updated_at', new Date(Date.now() - 7 * 86400000).toISOString())
      .limit(500);
    this.assert(error);
    return (data ?? [])
      .map((r) => ({
        ...(r.data as Fixture),
        availability: {
          status: 'stale' as const,
          source: 'Opgeslagen wedstrijddata',
          updatedAt: (r.data as Fixture).availability?.updatedAt ?? r.updated_at,
        },
      }))
      .filter((f) => Date.parse(f.availability.updatedAt) >= Date.now() - 7 * 86400000);
  }
  async storedLeagueHistory(leagueId: string, cutoff: string): Promise<Fixture[]> {
    const { data, error } = await this.db
      .from('fixtures')
      .select('data,updated_at')
      .eq('league_id', leagueId)
      .eq('status', 'finished')
      .lt('kickoff', cutoff)
      .order('kickoff', { ascending: false })
      .limit(1000);
    this.assert(error);
    return (data ?? []).map((r) => ({
      ...(r.data as Fixture),
      availability: {
        status: 'stale' as const,
        source: 'Opgeslagen wedstrijddata',
        updatedAt: (r.data as Fixture).availability?.updatedAt ?? r.updated_at,
      },
    }));
  }
  async fixture(id: string): Promise<Fixture | null> {
    const { data, error } = await this.db
      .from('fixtures')
      .select('data')
      .eq('id', id)
      .maybeSingle();
    this.assert(error);
    return data?.data ?? null;
  }
  async team(id: string): Promise<Team | null> {
    const { data, error } = await this.db.from('teams').select('data').eq('id', id).maybeSingle();
    this.assert(error);
    return data?.data ?? null;
  }
  async saveStats(f: Fixture, provider: string) {
    if (!f.statistics) return;
    const { error } = await this.db
      .from('fixture_statistics')
      .upsert({ fixture_id: f.id, provider, data: f.statistics });
    this.assert(error);
    for (const side of ['home', 'away'] as const) {
      const result = await this.db
        .from('team_match_stats')
        .upsert({ fixture_id: f.id, team_id: f[side].id, provider, data: f.statistics[side] });
      this.assert(result.error);
    }
  }
  async stats(id: string, provider: string) {
    const { data, error } = await this.db
      .from('fixture_statistics')
      .select('data')
      .eq('fixture_id', id)
      .eq('provider', provider)
      .maybeSingle();
    this.assert(error);
    return (data?.data as Fixture['statistics']) ?? null;
  }
  async events(id: string, provider: string): Promise<unknown[] | null> {
    const { data, error } = await this.db
      .from('fixture_events')
      .select('data')
      .eq('fixture_id', id)
      .eq('provider', provider)
      .maybeSingle();
    this.assert(error);
    return data?.data ?? null;
  }
  async saveEvents(id: string, provider: string, events: unknown) {
    const { error } = await this.db
      .from('fixture_events')
      .upsert({ fixture_id: id, provider, data: events });
    this.assert(error);
  }
}
