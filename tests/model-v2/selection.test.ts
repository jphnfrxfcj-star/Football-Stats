import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createServer, type ViteDevServer } from 'vite';
import { createSelectionDemo } from './fixtures/selection';

const script = '../../scripts/model-v2/selection.mjs';
let server: ViteDevServer;
type OfferItem = {
  id: string;
  fixtureId: string;
  eligible: boolean;
  probability: number | null;
  decimal: number | null;
  breakEven: number | null;
  margin: number | null;
  reason: string | null;
  priceReason: string | null;
  observedAt: string | null;
  fallback: boolean;
};
type SelectionList = {
  top3: OfferItem[];
  offer: OfferItem[];
  combinations: { legs: { fixtureId: string; decimal: number }[] }[];
  search: { conflicting: number };
  counts: { total: number };
};
let report: { A: SelectionList; B: SelectionList; C: SelectionList };

beforeAll(async () => {
  server = await createServer({ server: { middlewareMode: true, hmr: false } });
  const { selection } = await import(script);
  const demo = createSelectionDemo();
  report = await selection(server, { matches: demo.matches, odds: demo.odds, ...demo.options });
});

afterAll(async () => {
  await server?.close();
});

describe('M2 synthetic selection lists', () => {
  it('compares A, B and C on the same seven duels and exposes complete top-three lists', () => {
    expect(report.A.offer).toHaveLength(7);
    expect(report.B.offer).toHaveLength(7);
    expect(report.C.offer).toHaveLength(7);
    for (const list of [report.A, report.B, report.C]) {
      expect(list.top3).toHaveLength(3);
      expect(list.counts.total).toBe(7);
    }
  });

  it('distinguishes the 3 of 5 and 4 of 5 historical cases at an 80% threshold', () => {
    for (const list of [report.A, report.B]) {
      expect(list.offer.find((item) => item.fixtureId === 'duel-3-of-5')).toMatchObject({
        eligible: false,
        reason: 'historical-threshold',
      });
      expect(list.offer.find((item) => item.fixtureId === 'duel-4-of-5')).toMatchObject({
        eligible: true,
        reason: null,
      });
    }
    expect(report.C.offer.find((item) => item.fixtureId === 'duel-3-of-5')).toMatchObject({
      eligible: true,
      probability: expect.any(Number),
      reason: null,
    });
  });

  it('uses the newest quote even when an older quote had better odds', () => {
    const item = report.C.offer.find((entry) => entry.fixtureId === 'duel-3-of-5')!;
    expect(item.decimal).toBe(1.8);
    expect(item.observedAt).toBe('2026-09-12T11:55:00.000Z');
    expect(item.breakEven).toBeCloseTo(1 / 1.8, 12);
    expect(item.margin).toBeCloseTo(item.probability! - 1 / 1.8, 12);
  });

  it('accepts a quote exactly 15 minutes old and marks older and future-only prices', () => {
    expect(report.C.offer.find((item) => item.fixtureId === 'duel-4-of-5')).toMatchObject({
      decimal: 2.2,
      observedAt: '2026-09-12T11:45:00.000Z',
      priceReason: null,
    });
    expect(report.C.offer.find((item) => item.fixtureId === 'duel-third')).toMatchObject({
      decimal: null,
      priceReason: 'stale-price',
    });
    expect(report.C.offer.find((item) => item.fixtureId === 'duel-fifth')).toMatchObject({
      decimal: null,
      priceReason: 'future-price',
    });
    expect(report.C.offer.find((item) => item.fixtureId === 'duel-fourth')).toMatchObject({
      decimal: 2.4,
      priceReason: null,
    });
  });

  it('retains probabilities without ranking snapshot prices or forming combinations', async () => {
    const { selection } = await import(script);
    const demo = createSelectionDemo();
    const result = await selection(server, {
      ...demo,
      ...demo.options,
      odds: { ...demo.odds, kind: 'snapshot' },
    });
    for (const list of [result.A, result.B, result.C]) {
      expect(list.top3).toHaveLength(0);
      expect(list.combinations).toHaveLength(0);
      expect(list.counts.modelled).toBeGreaterThan(0);
      expect(list.counts.priceReasons['snapshot-price']).toBe(7);
    }
  });

  it('forms priced combinations without repeating a team and tracks conflicting paths', () => {
    expect(report.B.combinations.length).toBeGreaterThan(0);
    expect(report.C.search.conflicting).toBeGreaterThan(0);
    const teamsByFixture = new Map(
      createSelectionDemo().matches.map(({ fixture }) => [
        fixture.id,
        [fixture.home.id, fixture.away.id],
      ]),
    );
    for (const combo of report.C.combinations) {
      const teams = combo.legs.flatMap((leg) => teamsByFixture.get(leg.fixtureId)!);
      expect(new Set(teams).size).toBe(teams.length);
      expect(combo.legs.every((leg) => leg.decimal >= 1.1)).toBe(true);
    }
  });
});
