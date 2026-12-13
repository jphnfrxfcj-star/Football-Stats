import type { SupabaseClient } from '@supabase/supabase-js';
import type { ShadowStore } from './shadow';

function check(error: { message: string } | null, what: string) {
  if (error) throw new Error(`Model 2.0 storage failed (${what}): ${error.message}`);
}

/** Server-only storage. Inserts ignore duplicates, so a repeated run changes nothing. */
export function supabaseShadowStore(db: SupabaseClient): ShadowStore {
  return {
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
      check(error, 'results');
    },
    async logRun(startedAt, ok, report) {
      const { error } = await db.from('mv2_runs').insert({ started_at: startedAt, ok, report });
      check(error, 'run log');
    },
  };
}
