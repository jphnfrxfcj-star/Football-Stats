import { registerM3 } from '../../server/m3/register';
import { describe, expect, it, vi } from 'vitest';
import {
  dueForRegistration,
  LEAD_MS,
  runShadow,
  type PredictionRow,
  type PriceRow,
  type RegisterRow,
  type ResultRow,
  type ShadowSources,
  type ShadowStore,
} from '../../server/model-v2/shadow';
import { asFixture, league } from './fixtures/synthetic-league';
import type { Fixture } from '../../src/domain/models';

function memoryStore() {
  const register = new Map<string, RegisterRow>();
  const predictions = new Map<string, PredictionRow>();
  const prices = new Map<string, PriceRow>();
  const results: ResultRow[] = [];
  const runs: { ok: boolean; report: unknown }[] = [];
  const store: ShadowStore = {
    async upsertRegister(rows) {
      for (const r of rows) register.set(r.fixture_id, r);
    },
    async registeredPredictions(ids) {
      return new Set(
        ids.filter((id) => predictions.has(`${id}:btts`) && predictions.has(`${id}:over25`)),
      );
    },
    async insertPredictions(rows) {
      for (const r of rows) {
        const key = `${r.fixture_id}:${r.market}`;
        if (!predictions.has(key)) predictions.set(key, r);
      }
    },
    async insertPrices(rows) {
      for (const r of rows) {
        const key = `${r.fixture_id}:${r.market}:${r.bookmaker}:${r.observed_at}`;
        if (!prices.has(key)) prices.set(key, r);
      }
    },
    async insertResults(rows) {
      for (const r of rows) {
        const last = results
          .slice()
          .reverse()
          .find((old) => old.fixture_id === r.fixture_id);
        if (
          register.has(r.fixture_id) &&
          (last?.status !== r.status ||
            last.home_goals !== r.home_goals ||
            last.away_goals !== r.away_goals)
        )
          results.push(r);
      }
    },
    async logRun(_startedAt, ok, report) {
      runs.push({ ok, report });
    },
  };
  return { store, register, predictions, prices, results, runs };
}

const rows = league();
const target = rows[170];
const kickoff = Date.parse(`${target.date}T15:00:00.000Z`);
const history = rows.filter((r) => r.date < target.date).map((r) => asFixture(r));
const scheduled = asFixture(target, true);

function sources(fixture: Fixture, failHistory = false): ShadowSources {
  return {
    async fixtures(date) {
      return fixture.sourceDate === date ? [fixture] : [];
    },
    async history() {
      if (failHistory) throw new Error('source down');
      return history;
    },
    async prices(f) {
      return [
        {
          home: f.home.name,
          away: f.away.name,
          date: f.sourceDate!,
          kickoff: f.kickoff,
          market: 'btts',
          bookmaker: 'Unibet België',
          decimal: 1.8,
          updatedAt: '2026-01-01T10:00:00Z',
          observedAt: '2026-01-01T10:05:00Z',
        },
        {
          home: f.home.name,
          away: f.away.name,
          date: f.sourceDate!,
          kickoff: f.kickoff,
          market: 'home',
          bookmaker: 'Unibet België',
          decimal: 2.1,
          updatedAt: null,
        },
      ];
    },
  };
}

describe('Model 2.0 parallel registration', () => {
  it('registers only inside the 24-hour window with a 15-minute tolerance', () => {
    expect(dueForRegistration(scheduled, kickoff - 24 * 3600_000)).toBe(true);
    expect(dueForRegistration(scheduled, kickoff - 24 * 3600_000 - 15 * 60_000)).toBe(true);
    expect(dueForRegistration(scheduled, kickoff - 24 * 3600_000 - 16 * 60_000)).toBe(false);
    expect(dueForRegistration(scheduled, kickoff - 23 * 3600_000)).toBe(false);
    expect(dueForRegistration({ ...scheduled, kickoffKnown: false }, kickoff - 24 * 3600_000)).toBe(
      false,
    );
  });

  it('stores three estimates per market, prices for both markets, and never twice', async () => {
    const m = memoryStore();
    const now = kickoff - 24 * 3600_000 + 5 * 60_000;
    const first = await runShadow(sources(scheduled), m.store, now);
    expect(first.registered).toBe(2);
    expect(m.register.get(scheduled.id)?.kickoff_known).toBe(true);
    const btts = m.predictions.get(`${scheduled.id}:btts`)!;
    expect(btts.model_hash).toMatch(/^88413f34/);
    expect([btts.league, btts.existing, btts.m1].every((v) => typeof v === 'number')).toBe(true);
    expect(btts.kickoff_at_registration).toBe(scheduled.kickoff);
    expect([...m.prices.values()].map((p) => p.market)).toEqual(['btts']);
    expect([...m.prices.values()][0].observed_at).toBe('2026-01-01T10:05:00Z');

    const again = await runShadow(sources(scheduled), m.store, now + 10 * 60_000);
    expect(again.alreadyRegistered).toBe(1);
    expect(again.registered).toBe(0);
    expect(m.predictions.get(`${scheduled.id}:btts`)).toBe(btts);
  });

  it('records a failure and never fills a missed window later', async () => {
    const m = memoryStore();
    const now = kickoff - 24 * 3600_000;
    const report = await runShadow(sources(scheduled, true), m.store, now);
    expect(report.errors[0]).toContain('source down');
    expect(m.runs[0].ok).toBe(false);
    await runShadow(sources(scheduled), m.store, now + 60 * 60_000);
    expect(m.predictions.size).toBe(0);
    expect(m.register.has(scheduled.id)).toBe(true);
  });

  it('adds a corrected result as a new version and keeps the original', async () => {
    const m = memoryStore();
    const played = asFixture(target);
    await runShadow(sources(played), m.store, kickoff + 3 * 3600_000);
    await runShadow(
      sources({ ...played, homeGoals: played.homeGoals! + 1 }),
      m.store,
      kickoff + 6 * 3600_000,
    );
    expect(m.results).toHaveLength(2);
    expect(m.predictions.size).toBe(0);
  });

  it('rechecks older results, including a reversion, without backfilling the register', async () => {
    const m = memoryStore();
    const played = asFixture(target);
    const date = Date.parse(target.date);
    const slot = (days: number) => date + days * 86400_000 + (days - 4) * 15 * 60_000;
    await runShadow(sources(played), m.store, kickoff + 3 * 3600_000);
    const corrected = { ...played, homeGoals: played.homeGoals! + 1 };
    await runShadow(sources(corrected), m.store, slot(8));
    await runShadow(sources(corrected), m.store, slot(9));
    await runShadow(sources(played), m.store, slot(31));
    await runShadow(sources({ ...played, id: 'free-fixture-unknown' }), m.store, slot(31));
    expect(m.results.map((r) => r.home_goals)).toEqual([
      played.homeGoals,
      corrected.homeGoals,
      played.homeGoals,
    ]);
    expect(m.register.size).toBe(1);
    expect(m.predictions.size).toBe(0);
  });

  it('keeps new results when an old source day is unavailable', async () => {
    const m = memoryStore();
    const feed = sources(asFixture(target));
    const now = Date.parse(target.date) + 86400_000;
    const run = await runShadow(
      {
        ...feed,
        async fixtures(date) {
          if (Date.parse(date) === now - 4 * 86400_000) throw new Error('archive offline');
          return feed.fixtures(date);
        },
      },
      m.store,
      now,
    );
    expect(run.errors[0]).toContain('archive offline');
    expect(m.results).toHaveLength(1);
  });
});

it('appends a frozen Over 1.5 pair exactly once without affecting Model 2.0', async () => {
  const m = memoryStore();
  const baseline = memoryStore();
  const now = kickoff - 24 * 3600_000;
  await runShadow(sources(scheduled), baseline.store, now);
  let reads = 0;
  const src = {
    ...sources(scheduled),
    history: async () => {
      reads++;
      return history;
    },
  };
  for (const at of [now, now + 60000]) {
    await runShadow(src, m.store, at, (h, f) => registerM3(h, f, () => at + 1000));
  }
  expect(reads).toBe(1);
  expect(m.predictions.size).toBe(2);
  expect(m.predictions.get(scheduled.id + ':btts')).toEqual(
    baseline.predictions.get(scheduled.id + ':btts'),
  );
  const row = m.predictions.get(scheduled.id + ':over25')!;
  expect(row).toMatchObject(baseline.predictions.get(scheduled.id + ':over25')!);
  expect(row.features).toMatchObject({
    m3_registered_at: new Date(now + 1000).toISOString(),
    m3_blend: expect.any(Number),
    q_probability: expect.any(Number),
    m3_weighted: expect.any(Number),
  });
  expect(registerM3(history, scheduled, () => now + 16 * 60000)).toEqual({});
  expect(registerM3(history, scheduled, () => kickoff)).toEqual({});
});

describe('runs between the whole hours', () => {
  it('reads nothing when no match reaches its registration moment', async () => {
    const m = memoryStore();
    const fixtures = vi.fn(async () => [scheduled]);
    const startsBetween = vi.fn(async () => false);
    const store = { ...m.store, startsBetween };
    const quarter = kickoff - LEAD_MS - 6 * 3600_000 + 15 * 60_000;
    await runShadow({ ...sources(scheduled), fixtures }, store, quarter);
    expect(fixtures).not.toHaveBeenCalled();
    expect(m.runs).toHaveLength(1);
    await runShadow({ ...sources(scheduled), fixtures }, store, quarter + 45 * 60_000);
    expect(fixtures).toHaveBeenCalledTimes(6);
    expect(startsBetween).toHaveBeenCalledOnce();
  });
  it('still registers a match at any quarter of the hour', async () => {
    const m = memoryStore();
    const store = { ...m.store, startsBetween: vi.fn(async () => true) };
    await runShadow(sources(scheduled), store, kickoff - LEAD_MS - 14 * 60_000);
    expect(m.predictions.size).toBe(2);
    expect(store.startsBetween).toHaveBeenCalledOnce();
  });
});
