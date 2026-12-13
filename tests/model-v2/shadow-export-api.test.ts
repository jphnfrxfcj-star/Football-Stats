import { afterEach, it, expect, vi } from 'vitest';
import { execFileSync } from 'node:child_process';
import { writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Context } from '@netlify/functions';
import handler from '../../netlify/functions/api';
import { loadShadowData } from '../../server/model-v2/report';
vi.mock('../../server/repositories/supabase', () => ({
  Repository: class {
    rateLimit() {
      return true;
    }
  },
}));
vi.mock('../../server/model-v2/report', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../server/model-v2/report')>()),
  loadShadowData: vi.fn(),
}));
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});
const get = (query: string) =>
  handler(new Request('http://localhost/api/model-v2/export?' + query), {
    ip: '127.0.0.1',
  } as Context);
it('blocks formal downloads before closure and sends both trial markets through the CLI', async () => {
  vi.stubEnv('DEMO_MODE', 'false');
  vi.stubEnv('SUPABASE_URL', 'https://test.supabase.co');
  vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'test');
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2034-07-07T23:59:59Z'));
  expect((await get('phase=formal')).status).toBe(403);
  expect((await get('phase=other')).status).toBe(400);
  expect(loadShadowData).not.toHaveBeenCalled();
  const f = {
    fixture_id: 'a',
    division: 'SP1',
    home: 'A',
    away: 'B',
    kickoff: '2025-12-15T12:00:00Z',
    first_seen: '2025-12-13T15:00:00Z',
    status: 'finished',
    kickoff_known: true,
  };
  vi.mocked(loadShadowData).mockResolvedValue({
    fixtures: [
      f,
      { ...f, fixture_id: 'old', kickoff: f.first_seen },
      { ...f, fixture_id: 'formal', kickoff: '2027-07-01T00:00:00Z' },
    ],
    results: [
      {
        fixture_id: 'a',
        status: 'finished',
        home_goals: 2,
        away_goals: 1,
        recorded_at: '2025-12-15T14:00:00Z',
      },
    ],
    predictions: [],
    prices: [],
    runs: [],
  });
  const dir = mkdtempSync(join(tmpdir(), 'matchday-'));
  try {
    for (const market of ['btts', 'over25']) {
      const response = await get('market=' + market);
      const file = join(dir, market + '.json');
      writeFileSync(file, await response.text());
      const report = JSON.parse(
        execFileSync(process.execPath, ['scripts/model-v2/validation-report.mjs', file], {
          encoding: 'utf8',
        }),
      );
      expect(report).toMatchObject({
        market,
        phase: 'trial',
        decision: 'hold',
        completed: false,
        missed: 1,
        registered: 1,
      });
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  vi.setSystemTime(new Date('2034-07-08T00:00:00Z'));
  const formal = await (await get('phase=formal')).json();
  expect(formal.records.map((r: { eventKey: string }) => r.eventKey)).toEqual(['formal']);
});
