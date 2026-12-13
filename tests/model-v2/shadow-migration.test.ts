import { describe, expect, it, vi } from 'vitest';
import { supabaseShadowStore } from '../../server/model-v2/supabase-store';
import type { SupabaseClient } from '@supabase/supabase-js';

const at = '2026-12-13T14:00:00Z';
const result = {
  fixture_id: 'a',
  status: 'finished',
  home_goals: 1,
  away_goals: 0,
  source: 'test',
} as const;
function setup(code?: string) {
  const rpc = vi.fn().mockResolvedValue({ error: code ? { code, message: code } : null });
  const upsert = vi.fn().mockResolvedValue({ error: null });
  const from = vi.fn((table: string) => {
    if (table === 'mv2_fixtures')
      return { select: () => ({ in: async () => ({ data: [{ fixture_id: 'a' }], error: null }) }) };
    if (table === 'mv2_results') return { upsert };
    throw new Error(table);
  });
  return {
    rpc,
    from,
    upsert,
    store: supabaseShadowStore({ rpc, from } as unknown as SupabaseClient),
  };
}
describe('result storage during migration 003', () => {
  it('uses the old unique key for registered fixtures only while the RPC is missing', async () => {
    const { store, upsert } = setup('PGRST202');
    await store.insertResults([result, { ...result, fixture_id: 'unknown' }], at);
    expect(upsert).toHaveBeenCalledWith([result], {
      onConflict: 'fixture_id,status,home_goals,away_goals',
      ignoreDuplicates: true,
    });
  });
  it('uses only the new writer when available', async () => {
    const { store, rpc, from } = setup();
    await store.insertResults([result], at);
    expect(rpc).toHaveBeenCalledWith('mv2_append_results', {
      observations: [result],
      run_started_at: at,
    });
    expect(from).not.toHaveBeenCalled();
  });
  it('propagates permission failures without retrying via the legacy writer', async () => {
    const { store, from } = setup('42501');
    await expect(store.insertResults([result], at)).rejects.toThrow('42501');
    expect(from).not.toHaveBeenCalled();
  });
});
