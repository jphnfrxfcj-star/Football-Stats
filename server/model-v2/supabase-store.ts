import type { SupabaseClient } from '@supabase/supabase-js';
import type { ShadowStore } from './shadow';

function check(error: { message: string } | null, what: string) {
  if (error) throw new Error(`Model 2.0 storage failed (${what}): ${error.message}`);
}

/** Server-only storage. Inserts ignore duplicates, so a repeated run changes nothing. */
export function supabaseShadowStore(db: SupabaseClient): ShadowStore {
  return {
    async startsBetween(from, to) {
      const { data, error } = await db
        .from('mv2_fixtures')
        .select('fixture_id')
        .gte('kickoff', new Date(from).toISOString())
        .lte('kickoff', new Date(to).toISOString())
        .limit(1);
      check(error, 'kickoffs');
      return !!data?.length;
    },
    async upsertRegister(rows) {
      for (let i = 0; i < rows.length; i += 200) {
        const { error } = await db
          .from('mv2_fixtures')
          .upsert(rows.slice(i, i + 200), { onConflict: 'fixture_id' });
        check(error, 'register');
      }
    },
    async registeredPredictions(ids) {
      if (!ids.length) return new Set();
      const { data, error } = await db
        .from('mv2_predictions')
        .select('fixture_id,market')
        .in('fixture_id', ids);
      check(error, 'lookup');
      const markets = new Map<string, number>();
      for (const row of data ?? [])
        markets.set(row.fixture_id, (markets.get(row.fixture_id) ?? 0) + 1);
      // A fixture counts as done only when both markets were registered.
      return new Set([...markets].filter(([, n]) => n >= 2).map(([id]) => id));
    },
    async insertPredictions(rows) {
      if (!rows.length) return;
      const { error } = await db
        .from('mv2_predictions')
        .upsert(rows, { onConflict: 'fixture_id,market', ignoreDuplicates: true });
      check(error, 'predictions');
    },
    async insertPrices(rows) {
      if (!rows.length) return;
      const { error } = await db.from('mv2_prices').upsert(rows, {
        onConflict: 'fixture_id,market,bookmaker,observed_at',
        ignoreDuplicates: true,
      });
      check(error, 'prices');
    },
    async insertResults(rows, startedAt) {
      if (!rows.length) return;
      const { error } = await db.rpc('mv2_append_results', {
        observations: rows,
        run_started_at: startedAt,
      });
      // A project on migration 002 has no RPC yet. Never retry a failed RPC
      // via another writer when the function exists (including permission errors).
      if (error?.code !== 'PGRST202') {
        check(error, 'results');
        return;
      }
      console.warn('Model 2.0: mv2_append_results unavailable, using migration 002');
      // Only fixtures that are in the register; others are outside the measurement.
      const { data, error: lookup } = await db
        .from('mv2_fixtures')
        .select('fixture_id')
        .in(
          'fixture_id',
          rows.map((r) => r.fixture_id),
        );
      check(lookup, 'result lookup');
      const known = new Set((data ?? []).map((r) => r.fixture_id));
      const insert = rows.filter((r) => known.has(r.fixture_id));
      if (!insert.length) return;
      const { error: legacyError } = await db.from('mv2_results').upsert(insert, {
        onConflict: 'fixture_id,status,home_goals,away_goals',
        ignoreDuplicates: true,
      });
      check(legacyError, 'results');
    },
    async logRun(startedAt, ok, report) {
      const { error } = await db.from('mv2_runs').insert({ started_at: startedAt, ok, report });
      check(error, 'run log');
    },
  };
}
