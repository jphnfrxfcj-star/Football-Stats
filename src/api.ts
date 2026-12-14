import { cachedRead, seedRead } from './lib/read-cache';
import type { ShadowReport } from '../server/model-v2/report';
import type { ModelV2Estimates } from '../server/model-v2/estimates';
import type { ComboResult } from './domain/combo-history';
import { buildMarkets, type MarketsReport } from './analysis/combinations';
import { buildOddsBoard, type OddsBoardReport } from './analysis/odds-board';
import { getJson as get } from './lib/http';
import type { PlayerReport } from './domain/players';
import type { SpotlightReport, OddsSnapshot } from './domain/spotlight';
import { buildSpotlight } from './analysis/spotlight';
import { demoFixtures, demoLeague, demoMatch } from './demo/data';
import type { Fixture, League, MatchData } from './domain/models';
import { analyze, type Analysis } from './analysis/engine';
import { probabilities, type Probability } from './analysis/probability';
// An unconfigured first deployment is explicitly a demo; false opts into live mode.
export const isDemo = import.meta.env.VITE_DEMO_MODE !== 'false';
export interface AnalysisResponse {
  data: MatchData;
  analysis: Analysis;
  probabilities: Probability[];
}
export interface ProgramResponse {
  fixtures: Fixture[];
  /** Stored 1/X/2 list prices; null when none were ready within the server's short budget. */
  prices: { complete: boolean; report: OddsSnapshot } | null;
}
export const api = {
  /** Fixtures for a day plus already stored prices. Shares the fixture list with Analyse. */
  program: async (
    date: string,
    signal?: AbortSignal,
    refresh = false,
  ): Promise<ProgramResponse> => {
    if (isDemo) return { fixtures: await api.fixtures(date, signal, refresh), prices: null };
    const raw = await cachedRead<ProgramResponse | Fixture[]>(
      `program?date=${date}`,
      signal,
      refresh,
    );
    // A plain list (an older server) is the fixtures without stored prices.
    const result: ProgramResponse = Array.isArray(raw)
      ? { fixtures: raw, prices: null }
      : { fixtures: Array.isArray(raw?.fixtures) ? raw.fixtures : [], prices: raw?.prices ?? null };
    seedRead(`fixtures?date=${date}`, result.fixtures);
    return result;
  },
  modelV2Report: (signal?: AbortSignal): Promise<ShadowReport> => get('model-v2/report', signal),
  modelV2Estimates: (date: string, signal?: AbortSignal): Promise<ModelV2Estimates> =>
    get(`model-v2/estimates?date=${encodeURIComponent(date)}`, signal),
  oddsBoard: (
    date: string,
    days: number,
    signal?: AbortSignal,
    refresh = false,
  ): Promise<OddsBoardReport> =>
    isDemo
      ? Promise.resolve(
          buildOddsBoard(
            Array.from({ length: days }, (_, i) =>
              new Date(Date.parse(date) + i * 86400000).toISOString().slice(0, 10),
            ).flatMap((day) => demoFixtures(day).map((fixture) => demoMatch(fixture.id)!)),
            {
              source: 'Demo',
              kind: 'snapshot',
              fetchedAt: new Date().toISOString(),
              quotes: [],
              message: 'Fictieve wedstrijdhistorie. De demo bevat geen bookmakerodds.',
            },
            Date.parse(`${date}T00:00:00Z`),
          ),
        )
      : cachedRead(`odds-board?date=${date}&days=${days}`, signal, refresh, 15000),
  results: (
    ids: string[],
    signal?: AbortSignal,
  ): Promise<{ checkedAt: string; results: ComboResult[] }> =>
    isDemo
      ? Promise.resolve({
          checkedAt: new Date().toISOString(),
          results: ids.flatMap((id) => {
            const d = demoMatch(id);
            return d ? [d.fixture] : [];
          }),
        })
      : get(`results?ids=${ids.map(encodeURIComponent).join(',')}`, signal),
  programOdds: (date: string, signal?: AbortSignal): Promise<OddsSnapshot> =>
    isDemo
      ? Promise.resolve({
          source: 'Demo',
          kind: 'snapshot',
          fetchedAt: new Date().toISOString(),
          quotes: [],
          message: 'Geen bookmakerprijzen in de demo.',
        })
      : get(`odds?date=${date}`, signal),
  markets: (
    date: string,
    window: number,
    signal?: AbortSignal,
    days = 1,
    minimumRate = 100,
  ): Promise<MarketsReport> =>
    isDemo
      ? Promise.resolve(
          buildMarkets(
            Array.from({ length: days }, (_, i) =>
              new Date(Date.parse(date) + i * 86400000).toISOString().slice(0, 10),
            ).flatMap((day) => demoFixtures(day).map((f) => ({ ...demoMatch(f.id)!, fixture: f }))),
            {
              source: 'Demo',
              kind: 'snapshot',
              fetchedAt: new Date().toISOString(),
              quotes: [],
              message: 'Fictieve wedstrijdhistorie. De demo bevat geen bookmakerodds.',
            },
            window,
            Date.parse(`${date}T00:00:00Z`),
            minimumRate,
          ),
        )
      : get(
          `markets?date=${date}&window=${window}&days=${days}&minimumRate=${minimumRate}`,
          signal,
        ),
  odds: (id: string, signal?: AbortSignal): Promise<OddsSnapshot> =>
    isDemo
      ? Promise.resolve({
          source: 'Demo',
          kind: 'snapshot',
          fetchedAt: new Date().toISOString(),
          quotes: [],
          message: 'De demo bevat geen bookmakerodds.',
        })
      : get(`match/${encodeURIComponent(id)}/odds`, signal),
  players: (id: string, signal?: AbortSignal): Promise<PlayerReport> =>
    isDemo
      ? Promise.resolve({
          source: 'Demo',
          fetchedAt: new Date().toISOString(),
          teams: [],
          matches: [],
          warnings: [
            'Spelergegevens zijn beschikbaar bij echte wedstrijden; de demo bevat geen verzonnen spelers.',
          ],
        })
      : get(`match/${encodeURIComponent(id)}/players`, signal),
  spotlight: (date: string, signal?: AbortSignal): Promise<SpotlightReport> => {
    if (!isDemo) return get(`spotlight?date=${date}`, signal);
    const matches = demoFixtures(date).map((fixture) => {
      const data = demoMatch(fixture.id)!,
        analysis = analyze(data);
      return {
        fixture,
        probabilities: probabilities(data, analysis),
        homeSamples: analysis.home[2].available,
        awaySamples: analysis.away[2].available,
      };
    });
    return Promise.resolve(
      buildSpotlight(
        matches,
        {
          source: 'Demo',
          kind: 'snapshot',
          fetchedAt: new Date().toISOString(),
          quotes: [],
          message: 'Voorbeeld van modelkansen op fictieve wedstrijden. Geen bookmakerodds.',
        },
        Date.parse(`${date}T00:00:00Z`),
      ),
    );
  },
  fixtures: (date: string, signal?: AbortSignal, refresh = false): Promise<Fixture[]> =>
    isDemo
      ? Promise.resolve(demoFixtures(date))
      : cachedRead(`fixtures?date=${date}`, signal, refresh),
  leagues: (signal?: AbortSignal): Promise<League[]> =>
    isDemo ? Promise.resolve([demoLeague]) : get('leagues', signal),
  analysis: (id: string, signal?: AbortSignal, refresh = false): Promise<AnalysisResponse> => {
    if (!isDemo) return cachedRead(`match/${encodeURIComponent(id)}/analysis`, signal, refresh);
    const data = demoMatch(id);
    return data
      ? Promise.resolve({ data, analysis: analyze(data), probabilities: probabilities(data) })
      : Promise.reject(new Error('Wedstrijd niet gevonden'));
  },
};
