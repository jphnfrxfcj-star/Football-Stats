import { cacheKey as championsKey, type Snapshot } from '../../server/champions';
import { championsPrices, reportFor } from '../../server/champions-detail';
import { championsEnabled, championsDay, emptyDay } from '../../server/champions';
import {
  CLOSE,
  buildShadowExport,
  buildShadowReport,
  loadShadowData,
} from '../../server/model-v2/report';
import { MODEL_HASH } from '../../server/model-v2/features';
import { modelV2Estimates, HISTORY_FROM } from '../../server/model-v2/estimates';
import { withProProbabilities } from '../../src/analysis/pro';
import { downloadSource, FreeFootballProvider } from '../../server/providers/free-football';
import { sourceReader } from '../../server/providers/source-reader';
import type { Division } from '../../src/domain/competitions';
import type { Fixture } from '../../src/domain/models';
import { orgSeasonReader } from '../../server/providers/football-data-org';
import { markVisit } from '../../server/activity';
import { afterResponse, withRequestScope, type RequestScope } from '../../server/request-scope';
import { measurePhase, withServerTiming } from '../../server/timing';
import { MultiLeagueProvider } from '../../server/providers/multi-league';
import { ResilientFootballProvider } from '../../server/providers/resilient-football';
import { anyForm, buildMarkets, comboRates } from '../../src/analysis/combinations';
import { buildOddsBoard } from '../../src/analysis/odds-board';
import { getOdds } from '../../server/providers/odds';
import { canonicalClubName } from '../../src/domain/club-names';
import { playerReport } from '../../server/providers/espn-players';
import { buildSpotlight } from '../../src/analysis/spotlight';
import type { Config, Context } from '@netlify/functions';
import { timingSafeEqual, createHash } from 'node:crypto';
import { z } from 'zod';
import { ServiceError } from '../../server/errors';
import { serverConfig } from '../../server/config';
import { ApiFootballProvider } from '../../server/providers/api-football';
import { Repository } from '../../server/repositories/supabase';
import { BusyError, FootballService } from '../../server/service';
import { demoFixtures, demoLeague, demoMatch, today } from '../../src/demo/data';
import { analyze, summarize } from '../../src/analysis/engine';
import { probabilities } from '../../src/analysis/probability';
// Close to the database: from the default region in Ohio every query crossed the ocean twice.
export const config: Config = { region: 'dub' };
const dateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine(
    (d) => !Number.isNaN(Date.parse(d)) && new Date(d).toISOString().slice(0, 10) === d,
    'Invalid date',
  );
const idSchema = z
  .string()
  .min(1)
  .max(100)
  // The dot belongs to "St. Gilloise".
  .regex(/^[a-zA-Z0-9.-]+$/);
const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      ...(status === 503 ? { 'Retry-After': '5' } : {}),
    },
  });
let service: FootballService | undefined;
let modelHistory: ((division: Division) => Promise<Fixture[]>) | undefined;
/** Pro estimates for one day (M2 for btts/over25, M3 for over15; only over15 in B1, N1 and P1), cached for 30 minutes. */
function proEstimates(date: string) {
  const history = modelHistory!;
  return getService().cached(`model-v2:estimates:v3:${date}`, 1800, async () =>
    modelV2Estimates(await getService().fixtures(date), history),
  );
}
function getService() {
  if (service) return service;
  const config = serverConfig();
  const repository = new Repository(config.supabaseUrl, config.supabaseKey);
  const read = sourceReader(
    (key, ttl, load) => service!.cached(key, ttl, load),
    (url) => measurePhase('source', () => downloadSource(url)),
  );
  const org = orgSeasonReader(
    config.season,
    process.env.FOOTBALL_DATA_ORG_KEY?.trim(),
    (key, ttl, load) => service!.cached(key, ttl, load),
    () => repository.rateLimit('provider:football-data-org', 9, 60),
  );
  if (config.provider === 'free-football')
    modelHistory = (division) =>
      new FreeFootballProvider(config.season, read, division, org).modelHistory(HISTORY_FROM);
  const provider =
    config.provider === 'free-football'
      ? new ResilientFootballProvider(
          config.season,
          new MultiLeagueProvider(config.season, read, org),
          repository,
          read,
          (key, ttl, loader) => service!.cached(key, ttl, loader),
          process.env.FOOTBALL_DATA_ORG_KEY?.trim(),
        )
      : new ApiFootballProvider(
          config.apiKey,
          process.env.SUPPORTED_LEAGUE_ID,
          String(config.season),
        );
  service = new FootballService(provider, repository);
  return service;
}
class RateLimitError extends Error {}
/** These answer from stored copies. Whatever they still have to fetch waits at a lock. */
const storedFirst = [
  'program',
  'fixtures',
  'match',
  'odds-board',
  'spotlight',
  'markets',
  'odds',
  'leagues',
  'champions-league',
  'champions-odds',
  'model-v2/estimates',
];
async function route(request: Request, context: Context, scope: RequestScope) {
  try {
    const url = new URL(request.url);
    const path = url.pathname
      .replace(/^\/(?:api|\.netlify\/functions\/api)\/?/, '')
      .split('/')
      .filter(Boolean);
    const isSync = path[0] === 'sync';
    if (request.method !== (isSync ? 'POST' : 'GET'))
      return json({ error: 'Methode niet toegestaan' }, 405);
    if (isSync) {
      const expected = process.env.SYNC_SECRET,
        provided = request.headers.get('authorization')?.replace(/^Bearer /, '');
      if (
        !expected ||
        !provided ||
        !timingSafeEqual(
          createHash('sha256').update(expected).digest(),
          createHash('sha256').update(provided).digest(),
        )
      )
        return json({ error: 'Niet geautoriseerd' }, 401);
    }
    const demo = process.env.DEMO_MODE !== 'false';
    const svc = demo ? null : getService();
    if (svc) {
      const ip = context.ip ?? 'unknown';
      const bucket = createHash('sha256').update(ip).digest('hex');
      scope.admitted = measurePhase('rate_limit', () =>
        Promise.all([
          svc.repo.rateLimit(`${isSync ? 'sync' : 'read'}:${bucket}`, isSync ? 5 : 60, 60),
          svc.repo.rateLimit('global:api', 300, 60),
        ]),
      ).then((allowed) => {
        if (allowed.some((value) => !value)) throw new RateLimitError();
      });
      // The handler checks the outcome; until then a refusal is not an unhandled error.
      scope.admitted.catch(() => undefined);
      // Keeps the background task at full speed while someone uses the app.
      if (!isSync)
        void scope.admitted
          .then(() => afterResponse('visit', () => markVisit(svc.repo)))
          .catch(() => undefined);
      if (!storedFirst.some((name) => name === path[0] || name === path.slice(0, 2).join('/')))
        await scope.admitted;
    }
    if (path[0] === 'champions-odds' && path.length === 1) {
      const date = dateSchema.parse(url.searchParams.get('date'));
      if (!svc || !championsEnabled() || process.env.CHAMPIONS_ODDS_ENABLED === 'false')
        return json({});
      const prices = await championsPrices(svc.repo, serverConfig().season, date, async (matches) =>
        (await import('../../server/providers/champions-odds')).fetchChampionsOdds(matches),
      );
      return json(prices);
    }
    if (path[0] === 'champions-analysis' && path.length === 2) {
      const id = z
        .string()
        .regex(/^\d{1,12}$/)
        .parse(path[1]);
      if (!svc || !championsEnabled()) return json({ error: 'Wedstrijd niet gevonden' }, 404);
      const season = serverConfig().season;
      const snapshot = await svc.repo.cached<Snapshot>(championsKey(season));
      if (!snapshot) return json({ error: 'Kalender niet beschikbaar' }, 503);
      const { history } = await import('../../server/champions-history');
      const report = reportFor(snapshot, season, id, history);
      return report ? json(report) : json({ error: 'Wedstrijd niet gevonden' }, 404);
    }
    if (path[0] === 'champions-league' && path.length === 1) {
      const date = dateSchema.parse(url.searchParams.get('date'));
      const day =
        !svc || !championsEnabled()
          ? emptyDay('disabled')
          : await championsDay(svc.repo, serverConfig().season, date).catch(() =>
              emptyDay('unavailable'),
            );
      const response = json(day);
      if (day.status === 'ready' && !request.headers.has('authorization')) {
        response.headers.set('Cache-Control', 'public, max-age=30');
        response.headers.set('Netlify-CDN-Cache-Control', 'public, durable, s-maxage=120');
        response.headers.set('Netlify-Vary', 'query=date');
      } else if (!request.headers.has('authorization')) {
        response.headers.set('Netlify-CDN-Cache-Control', 'no-store');
      }
      return response;
    }
    if (path[0] === 'model-v2' && path.length === 2 && path[1] === 'estimates') {
      if (demo || !modelHistory)
        return json({ error: 'Model 2.0 draait alleen met echte gegevens.' }, 404);
      const date = dateSchema.parse(url.searchParams.get('date') ?? today());
      // Estimates are cached briefly and never written to the measurement tables.
      return json(await proEstimates(date));
    }
    if (path[0] === 'model-v2' && path.length === 2 && ['report', 'export'].includes(path[1])) {
      if (demo) return json({ error: 'Model 2.0 draait alleen met echte gegevens.' }, 404);
      const now = Date.now();
      const phase = z.enum(['trial', 'formal']).parse(url.searchParams.get('phase') ?? 'trial');
      if (path[1] === 'export' && phase === 'formal' && now < CLOSE)
        return json({ error: 'De formele meting is nog niet afgesloten.' }, 403);
      const data = await loadShadowData(svc!.repo.db);
      if (path[1] === 'report')
        return json(
          buildShadowReport(
            data.fixtures,
            data.predictions,
            data.results,
            data.runs,
            now,
            data.prices,
          ),
        );
      const market = z.enum(['btts', 'over25']).parse(url.searchParams.get('market') ?? 'btts');
      return json(
        buildShadowExport(
          market,
          data.fixtures,
          data.predictions,
          data.results,
          MODEL_HASH,
          now,
          phase,
        ),
      );
    }
    if (path[0] === 'leagues' && path.length === 1)
      return json(demo ? [demoLeague] : await svc!.leagues());
    if (path[0] === 'odds-board' && path.length === 1) {
      const date = dateSchema.parse(url.searchParams.get('date') ?? today());
      const days = z.coerce
        .number()
        .refine((n) => [1, 3, 8].includes(n))
        .parse(url.searchParams.get('days') ?? 1);
      if (!demo) return json(await svc!.oddsBoard(date, days));
      const matches = Array.from({ length: days }, (_, i) =>
        new Date(Date.parse(date) + i * 86400000).toISOString().slice(0, 10),
      ).flatMap((day) => demoFixtures(day).map((fixture) => demoMatch(fixture.id)!));
      return json(
        buildOddsBoard(
          matches,
          {
            source: 'Demo',
            kind: 'snapshot',
            fetchedAt: new Date().toISOString(),
            quotes: [],
            message: 'Fictieve wedstrijdhistorie. De demo bevat geen bookmakerodds.',
          },
          Date.parse(`${date}T00:00:00Z`),
        ),
      );
    }
    if (path[0] === 'markets' && path.length === 1) {
      const date = dateSchema.parse(url.searchParams.get('date') ?? today());
      const window = z.coerce
        .number()
        .refine((n) => [5, 10, 20].includes(n))
        .parse(url.searchParams.get('window') ?? 5);
      const days = z.coerce
        .number()
        .refine((n) => [1, 8].includes(n))
        .parse(url.searchParams.get('days') ?? 1);
      const minimumRate = z.coerce
        .number()
        .refine((n) => n === anyForm || comboRates.some((rate) => rate === n))
        .parse(url.searchParams.get('minimumRate') ?? 100);
      if (!demo) return json(await svc!.markets(date, window, days, minimumRate));
      return json(
        buildMarkets(
          Array.from({ length: days }, (_, i) =>
            new Date(Date.parse(date) + i * 86400000).toISOString().slice(0, 10),
          ).flatMap((day) => demoFixtures(day).map((f) => ({ ...demoMatch(f.id)!, fixture: f }))),
          {
            source: 'Demo',
            kind: 'snapshot',
            fetchedAt: new Date().toISOString(),
            quotes: [],
            message: 'Fictieve wedstrijdhistorie. Geen bookmakerodds.',
          },
          window,
          Date.parse(`${date}T00:00:00Z`),
          minimumRate,
        ),
      );
    }
    if (path[0] === 'spotlight' && path.length === 1) {
      const date = dateSchema.parse(url.searchParams.get('date') ?? today());
      // With ?model=pro the cards use Pro for BTTS, Over 1.5 and Over 2.5 (Basis elsewhere).
      const pro = url.searchParams.get('model') === 'pro' && !!modelHistory;
      if (!demo)
        return json(
          await svc!.spotlight(
            date,
            pro
              ? async (matches) => {
                  const estimates = await proEstimates(date).catch(() => null);
                  return withProProbabilities(matches, estimates);
                }
              : undefined,
          ),
        );
      const matches = demoFixtures(date).map((fixture) => {
        const data = demoMatch(fixture.id)!;
        const analysis = analyze(data);
        return {
          fixture,
          probabilities: probabilities(data, analysis),
          homeSamples: analysis.home[2].available,
          awaySamples: analysis.away[2].available,
        };
      });
      return json(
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
    }
    if (path[0] === 'odds' && path.length === 1) {
      const date = dateSchema.parse(url.searchParams.get('date') ?? today());
      return json(
        demo
          ? {
              source: 'Demo',
              kind: 'snapshot',
              fetchedAt: new Date().toISOString(),
              quotes: [],
              message: 'Geen bookmakerprijzen in de demo.',
            }
          : await svc!.programOdds(date),
      );
    }
    if (path[0] === 'results' && path.length === 1) {
      const ids = z
        .array(idSchema)
        .min(1)
        .max(50)
        .parse((url.searchParams.get('ids') ?? '').split(','));
      const results = demo
        ? ids.flatMap((id) => {
            const data = demoMatch(id);
            return data ? [data.fixture] : [];
          })
        : await svc!.repo.results([...new Set(ids)]);
      return json({ checkedAt: new Date().toISOString(), results });
    }
    if (path[0] === 'program' && path.length === 1) {
      const date = dateSchema.parse(url.searchParams.get('date') ?? today());
      return json(demo ? { fixtures: demoFixtures(date), prices: null } : await svc!.program(date));
    }
    if (path[0] === 'fixtures' && path.length === 1) {
      const date = dateSchema.parse(url.searchParams.get('date') ?? today());
      return json(demo ? demoFixtures(date) : await svc!.fixtures(date));
    }
    if (path[0] === 'match' && path.length >= 2 && path.length <= 3) {
      const id = idSchema.parse(path[1]);
      if (path[2] && !['analysis', 'h2h', 'players', 'odds'].includes(path[2]))
        return json({ error: 'Niet gevonden' }, 404);
      if (path[2] === 'odds') {
        if (demo)
          return json({
            source: 'Demo',
            kind: 'snapshot',
            fetchedAt: new Date().toISOString(),
            quotes: [],
            message: 'De demo bevat geen bookmakerodds.',
          });
        const fixture = await svc!.fixture(id);
        if (!fixture) return json({ error: 'Wedstrijd niet gevonden' }, 404);
        if (
          fixture.status !== 'scheduled' ||
          fixture.kickoffKnown === false ||
          Date.parse(fixture.kickoff) <= Date.now()
        )
          return json({
            source: 'Geen pre-matchodds',
            kind: 'snapshot',
            fetchedAt: new Date().toISOString(),
            quotes: [],
            message:
              'Deze vergelijking is alleen beschikbaar vóór een bekende aftrap. In-playodds vereisen een afzonderlijk live model.',
          });
        const odds = await getOdds(svc!, fixture);
        return json({
          ...odds,
          quotes: odds.quotes.filter(
            (q) =>
              q.home === canonicalClubName(fixture.home.name) &&
              q.away === canonicalClubName(fixture.away.name) &&
              q.date === (fixture.sourceDate ?? fixture.kickoff.slice(0, 10)) &&
              (q.kickoff === null ||
                Math.abs(Date.parse(q.kickoff) - Date.parse(fixture.kickoff)) <= 60000),
          ),
        });
      }
      if (path[2] === 'players') {
        if (demo)
          return json({
            source: 'Demo',
            fetchedAt: new Date().toISOString(),
            teams: [],
            matches: [],
            warnings: [
              'Spelergegevens zijn beschikbaar bij echte wedstrijden; de demo bevat geen verzonnen spelers.',
            ],
          });
        const result = await svc!.analysis(id);
        if (!result) return json({ error: 'Wedstrijd niet gevonden' }, 404);
        return json(
          await svc!.cached(
            `players-report:v4:${svc!.provider.cacheNamespace ?? svc!.provider.name}:${id}:${result.data.fixture.kickoff}`,
            300,
            () => playerReport(result.data, svc!),
          ),
        );
      }
      if (path[2] === 'analysis') {
        const data = demo ? demoMatch(id) : null;
        const result = demo
          ? data
            ? { data, analysis: analyze(data), probabilities: probabilities(data) }
            : null
          : await svc!.analysis(id);
        return result ? json(result) : json({ error: 'Wedstrijd niet gevonden' }, 404);
      }
      const fixture = demo ? demoMatch(id)?.fixture : await svc!.fixture(id);
      if (!fixture) return json({ error: 'Wedstrijd niet gevonden' }, 404);
      return json(
        path[2] === 'h2h' ? (demo ? demoMatch(id)!.h2h : await svc!.h2h(fixture)) : fixture,
      );
    }
    if (path[0] === 'team' && path.length === 3 && ['form', 'home-away'].includes(path[2])) {
      const id = idSchema.parse(path[1]),
        cutoff = dateSchema.parse(url.searchParams.get('before') ?? today());
      const team = demo ? null : await svc!.repo.team(id);
      if (!team) return json({ error: 'Team niet gevonden; open eerst een wedstrijd.' }, 404);
      const history = await svc!.history(team, `${cutoff}T00:00:00Z`);
      return json(
        path[2] === 'form'
          ? [5, 10, 20].map((n) => summarize(history, id, n))
          : {
              home: [5, 10, 20].map((n) => summarize(history, id, n, 'home')),
              away: [5, 10, 20].map((n) => summarize(history, id, n, 'away')),
            },
      );
    }
    if (isSync && path[1] === 'fixture' && path.length === 3) {
      const id = idSchema.parse(path[2]);
      if (demo) return json({ error: 'Synchronisatie is alleen beschikbaar in live-modus' }, 409);
      const result = await svc!.sync(id);
      return result ? json(result) : json({ error: 'Wedstrijd niet gevonden' }, 404);
    }
    return json({ error: 'Endpoint niet gevonden' }, 404);
  } catch (error) {
    return failure(error);
  }
}
function failure(error: unknown) {
  if (error instanceof RateLimitError)
    return json({ error: 'Te veel verzoeken. Probeer later opnieuw.' }, 429);
  if (error instanceof z.ZodError) return json({ error: 'Ongeldige API-parameters' }, 400);
  if (error instanceof BusyError) return json({ error: error.message, code: 'SYNC_BUSY' }, 503);
  if (error instanceof ServiceError) {
    console.error('API request failed', error.code);
    return json({ error: error.message, code: error.code }, 503);
  }
  console.error('API request failed', error instanceof Error ? error.message : 'Unknown error');
  return json(
    {
      error:
        'Gegevens zijn tijdelijk niet beschikbaar. Controleer de serverconfiguratie of probeer later opnieuw.',
    },
    503,
  );
}

// Only successful public reads are shared. Errors and authenticated writes remain no-store.
export default async function handler(request: Request, context: Context) {
  const scope: RequestScope = {};
  // A synchronisation is about the storing itself, so that one waits for every step.
  if (request.method === 'GET' && context.waitUntil)
    scope.waitUntil = (work) => context.waitUntil(work);
  return withServerTiming(async () => {
    const answer = await withRequestScope(scope, () => route(request, context, scope));
    // However quickly a stored answer was found, a visitor over the limit does not get it.
    const response = await (scope.admitted ?? Promise.resolve()).then(() => answer, failure);
    if (
      request.method === 'GET' &&
      response.status === 200 &&
      !response.headers.has('Netlify-CDN-Cache-Control') &&
      !request.headers.has('authorization')
    ) {
      response.headers.set('Cache-Control', 'public, max-age=30');
      response.headers.set('Netlify-CDN-Cache-Control', 'public, durable, s-maxage=60');
      response.headers.set('Netlify-Vary', 'query');
    }
    return response;
  });
}
