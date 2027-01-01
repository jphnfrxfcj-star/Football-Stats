import { previewSeconds, programTtl } from './activity';
import { divisions, fixtureDivision } from '../src/domain/competitions';
import { afterResponse } from './request-scope';
import { measurePhase, countTiming } from './timing';
import { packMarketHistory, unpackMarketHistory, type MarketHistory } from './market-history';
import { buildOddsBoard } from '../src/analysis/odds-board';
import { isUpcoming } from '../src/analysis/recap';
import { buildMarkets, fixtureQuotes } from '../src/analysis/combinations';
import { sleep } from '../src/lib/retry';
import { ServiceError, BusyError, sourceUnavailable } from './errors';
export { BusyError } from './errors';
import { buildSpotlight } from '../src/analysis/spotlight';
import { getOdds } from './providers/odds';
import { storedListPrices } from './providers/unibet';
import type { Fixture, MatchData, Team } from '../src/domain/models';
import { before } from '../src/domain/models';
import { analyze } from '../src/analysis/engine';
import { analysisWeights } from '../src/analysis/config';
import { probabilities } from '../src/analysis/probability';
import type { FootballDataProvider } from './providers/provider';
import { Repository } from './repositories/supabase';
export class FootballService {
  private inFlight = new Map<string, Promise<unknown>>();
  private async maintenance(operation: string, task: () => Promise<unknown>) {
    try {
      await task();
    } catch (error) {
      console.warn('Cache maintenance failed', {
        operation,
        code: error instanceof ServiceError ? error.code : 'UNKNOWN',
      });
    }
  }
  constructor(
    readonly provider: FootballDataProvider,
    readonly repo: Repository,
  ) {}
  async cached<T>(
    key: string,
    ttl: number,
    loader: () => Promise<T>,
    table = 'provider_cache',
    knownMiss = false,
  ): Promise<T> {
    const flightKey = `${table}:${key}`;
    const pending = this.inFlight.get(flightKey);
    if (pending) {
      countTiming('cache_join');
      return pending as Promise<T>;
    }
    const job = (async () => {
      const cached = knownMiss
        ? null
        : await measurePhase('cache_read', () => this.repo.cached<T>(key, table));
      if (cached !== null) {
        countTiming('cache_hit');
        return cached;
      }
      countTiming('cache_miss');
      if (!(await measurePhase('cache_lock', () => this.repo.lock(key)))) {
        // Another instance owns the work. Wait for its result; never steal or release its lock.
        for (const delay of [200, 400, 800]) {
          await measurePhase('cache_wait', () => sleep(delay));
          const ready = await measurePhase('cache_read', () => this.repo.cached<T>(key, table));
          if (ready !== null) return ready;
        }
        throw new BusyError(
          'Gegevens worden gesynchroniseerd. Probeer het over enkele seconden opnieuw.',
        );
      }
      const release = () => this.maintenance('unlock', () => this.repo.unlock(key));
      const log = (status: 'success' | 'error') =>
        this.maintenance('log', () => this.repo.log(key, status, this.provider.name));
      let data: T;
      try {
        const again = await measurePhase('cache_read', () => this.repo.cached<T>(key, table));
        if (again !== null) {
          await afterResponse('unlock', release);
          return again;
        }
        data = await measurePhase('cache_load', loader);
      } catch (error) {
        await afterResponse('unlock', async () => {
          await log('error');
          await release();
        });
        throw error;
      }
      // The lock stays until the copy is stored, so a second visitor never repeats the work.
      await afterResponse('store', async () => {
        try {
          // "Not found" is an answer for this visitor; the table only holds real results.
          if (data !== null && data !== undefined)
            await measurePhase('cache_write', () => this.repo.cache(key, data, ttl, table));
          await log('success');
        } catch (error) {
          await log('error');
          throw error;
        } finally {
          await release();
        }
      });
      return data;
    })();
    this.inFlight.set(flightKey, job);
    try {
      return await job;
    } finally {
      this.inFlight.delete(flightKey);
    }
  }
  /** A stored copy for work that already runs under the lock of its caller. */
  private async stored<T>(key: string, ttl: number, load: () => Promise<T>): Promise<T> {
    const known = await measurePhase('cache_read', () => this.repo.cached<T>(key));
    if (known !== null) {
      countTiming('cache_hit');
      return known;
    }
    countTiming('cache_miss');
    const data = await measurePhase('cache_load', load);
    await afterResponse('store', () =>
      measurePhase('cache_write', () => this.repo.cache(key, data, ttl)),
    );
    return data;
  }
  private scope() {
    return (
      this.provider.cacheNamespace ??
      `${this.provider.name}:${process.env.SUPPORTED_LEAGUE_ID ?? '39'}:${process.env.FOOTBALL_SEASON ?? '2026'}`
    );
  }
  private ext(entity: { refs: { provider: string; externalId: string }[] }) {
    const ref = entity.refs.find((r) => r.provider === this.provider.name);
    if (!ref) throw new Error('Missing provider mapping');
    return ref.externalId;
  }
  leagues() {
    return this.cached(`${this.scope()}:leagues`, 86400, () => this.provider.leagues());
  }
  fixtures(date: string) {
    return this.cached(this.fixturesKey(date), 300, async () => {
      return this.repo.saveFixtures(await this.provider.fixtures(date));
    });
  }
  /** Keep preparation separate from visitor locks so a slow background run cannot block a visit. */
  async prepareProgram(date: string, active = true) {
    const key = this.fixturesKey(date);
    const preparationKey = `program-prewarm:${key}`;
    if (!(await this.repo.lock(preparationKey))) return { skipped: true };
    try {
      // The Netlify background task can outlive the default 90-second DB lease.
      // A long/crashed run then blocks only another preparation, never visitors.
      await this.repo.extendLock(preparationKey, 16 * 60);
      const rows = await this.repo.saveFixtures(await this.provider.fixtures(date));
      await this.repo.cache(key, rows, programTtl(rows, active));
      return { skipped: false, fixtures: rows.length };
    } finally {
      await this.maintenance('unlock', () => this.repo.unlock(preparationKey));
    }
  }
  async prepareFuturePrograms(
    dates: string[],
    load: (dates: string[]) => Promise<Fixture[]>,
    active = true,
  ) {
    const lock = 'program-prewarm:week:' + this.scope();
    if (!(await this.repo.lock(lock))) return null;
    try {
      await this.repo.extendLock(lock, 16 * 60);
      const fixtures = await this.repo.saveFixtures(await load(dates));
      await this.repo.cachePrograms(
        dates.map((date) => ({
          key: this.fixturesKey(date),
          fixtures: fixtures.filter((f) => f.sourceDate === date),
        })),
        programTtl(fixtures, active),
      );
      return fixtures;
    } finally {
      await this.maintenance('unlock', () => this.repo.unlock(lock));
    }
  }
  private fixturesKey(date: string) {
    return `${this.scope()}:fixtures:${date}`;
  }
  /**
   * An upcoming match from the stored list of its day. That list is at most five minutes old
   * and is prepared for today and the next seven days, so no season has to be read again.
   */
  private async listedFixture(saved: Fixture) {
    if (!saved.sourceDate || !isUpcoming(saved)) return undefined;
    const day = await measurePhase('cache_read', () =>
      this.repo.cached<Fixture[]>(this.fixturesKey(saved.sourceDate!)),
    );
    return day?.find((f) => f.id === saved.id && isUpcoming(f));
  }
  async fixture(id: string) {
    const saved = await this.repo.fixture(id);
    if (saved && !saved.refs.some((r) => r.provider === this.provider.name)) return null;
    if (saved?.status === 'finished') return saved;
    const listed = saved && (await this.listedFixture(saved));
    if (listed) return listed;
    return this.cached(`${this.scope()}:fixture:${id}`, 120, async () => {
      const prefix = this.provider.fixtureIdPrefix;
      const ext = saved
        ? this.ext(saved)
        : prefix && id.startsWith(prefix)
          ? id.slice(prefix.length)
          : null;
      if (!ext) return null;
      const raw = await this.provider.fixture(ext, saved?.sourceDate);
      if (!raw) return null;
      const leagues = await this.leagues();
      if (!leagues.some((l) => l.id === raw.league.id)) return null;
      return (await this.repo.saveFixtures([raw]))[0];
    });
  }
  async history(team: Team, kickoff: string) {
    const fixtures = await this.cached(
      `${this.scope()}:history:${team.id}:${kickoff.slice(0, 10)}`,
      21600,
      async () => {
        return this.repo.saveFixtures(await this.provider.history(this.ext(team), kickoff));
      },
    );
    return this.repo.withStats(
      before(fixtures, kickoff),
      this.provider.statisticsProvider ?? this.provider.name,
    );
  }
  async h2h(f: Fixture) {
    return this.cached(
      `${this.scope()}:h2h:${f.home.id}:${f.away.id}:${f.kickoff.slice(0, 10)}`,
      86400,
      async () => {
        return before(
          await this.repo.saveFixtures(
            await this.provider.h2h(this.ext(f.home), this.ext(f.away), f.kickoff),
          ),
          f.kickoff,
        );
      },
      'h2h_cache',
    );
  }
  async data(id: string): Promise<MatchData | null> {
    const fixture = await this.fixture(id);
    if (!fixture) return null;
    const { homeHistory, awayHistory, h2h } = this.provider.matchHistory
      ? await this.stored(
          `${this.scope()}:match-history:v1:${id}:${fixture.kickoff}`,
          21600,
          async () => {
            const groups = await this.provider.matchHistory!(
              this.ext(fixture.home),
              this.ext(fixture.away),
              fixture.kickoff,
            );
            const unique = [
              ...new Map(
                Object.values(groups)
                  .flat()
                  .map((f) => [f.id, f]),
              ).values(),
            ];
            const saved = await this.repo.saveFixtures(unique);
            const byOriginalId = new Map(unique.map((f, index) => [f.id, saved[index]]));
            const canonical = (rows: Fixture[]) =>
              before(
                rows.map((f) => byOriginalId.get(f.id)!),
                fixture.kickoff,
              );
            return {
              homeHistory: canonical(groups.homeHistory),
              awayHistory: canonical(groups.awayHistory),
              h2h: canonical(groups.h2h),
            };
          },
        )
      : {
          homeHistory: await this.history(fixture.home, fixture.kickoff),
          awayHistory: await this.history(fixture.away, fixture.kickoff),
          h2h: await this.h2h(fixture),
        };
    return {
      fixture,
      homeHistory,
      awayHistory,
      h2h,
      source: 'live',
      sourceLabel: this.provider.label ?? 'API-Football',
      updatedAt: new Date().toISOString(),
      warnings: [
        ...(this.provider.warnings ?? [
          'Historie is beperkt tot het ingestelde competitieseizoen. Geavanceerde statistieken verschijnen na expliciete synchronisatie; beschikbaarheid hangt af van providerdekking.',
        ]),
        ...new Set(
          [fixture, ...homeHistory, ...awayHistory, ...h2h].flatMap(
            (f) => f.provenance?.conflicts ?? [],
          ),
        ),
      ],
    };
  }
  async analysis(id: string) {
    return this.cached(
      `${this.scope()}:analysis:${analysisWeights.version}:${id}`,
      900,
      async () => {
        const data = await this.data(id).catch(async (error) => {
          if (!sourceUnavailable(error) || !this.provider.fallbackData) throw error;
          const prefix = this.provider.fixtureIdPrefix;
          if (!prefix || !id.startsWith(prefix)) throw error;
          return this.provider.fallbackData(id.slice(prefix.length));
        });
        if (!data) return null;
        const analysis = analyze(data);
        return { data, analysis, probabilities: probabilities(data, analysis) };
      },
      'analysis_results',
    );
  }
  /**
   * The day's fixtures plus 1/X/2 prices that are already stored. The list never waits on
   * prices: a slow or failing price read is dropped after a short budget. Prices stay out
   * of the fixtures cache; their observation times are the original source reads.
   */
  async program(date: string, priceBudgetMs = 300) {
    const fixtures = await this.fixtures(date);
    const upcoming = fixtures.filter((f) => isUpcoming(f));
    if (!upcoming.length) return { fixtures, prices: null };
    const read = measurePhase('cache_read', () => storedListPrices(this, upcoming)).catch(
      () => null,
    );
    const budget = new Promise<null>((resolve) => setTimeout(() => resolve(null), priceBudgetMs));
    const stored = await Promise.race([read, budget]);
    if (!stored?.quotes.length) return { fixtures, prices: null };
    return {
      fixtures,
      prices: {
        complete: stored.complete,
        report: {
          source: 'Unibet België · openbare sportsbookfeed',
          kind: 'feed' as const,
          fetchedAt: new Date().toISOString(),
          quotes: upcoming
            .flatMap((f) => fixtureQuotes(f, { quotes: stored.quotes } as never))
            .filter((q) => ['home', 'draw', 'away'].includes(q.market)),
          message:
            'Unibet België: opgeslagen pre-matchprijzen uit de competitielijsten, maximaal vijf minuten oud. Quoteringstijdstip is de laatste prijswijziging.',
        },
      },
    };
  }
  async programOdds(date: string) {
    const fixtures = (await this.fixtures(date)).filter((f) => isUpcoming(f));
    if (!fixtures.length)
      return {
        source: 'Geen pre-matchodds nodig',
        kind: 'snapshot' as const,
        fetchedAt: new Date().toISOString(),
        quotes: [],
        message: 'Geen komende wedstrijden.',
      };
    const report = await getOdds(this, undefined, fixtures, 'program');
    return {
      ...report,
      quotes: fixtures
        .flatMap((f) => fixtureQuotes(f, report))
        .filter((q) => ['home', 'draw', 'away'].includes(q.market)),
    };
  }

  private marketKey(date: string, days: number) {
    return `${this.scope()}:markets-data:v5:${date}:${days}`;
  }
  private spotlightKey(date: string) {
    return `${this.scope()}:spotlight-models:v3:${date}`;
  }

  /** Prepare only the stable inputs. Prices and kickoff eligibility stay request-time decisions. */
  async preparePreviews(date: string, upcoming: Fixture[], active = true) {
    if (!upcoming.length || !this.provider.previewData) return { skipped: true };
    const market = this.marketKey(date, 1),
      spotlight = this.spotlightKey(date);
    const lock = 'program-prewarm:' + spotlight;
    if (!(await this.repo.lock(lock))) return { skipped: true };
    try {
      await this.repo.extendLock(lock, 16 * 60);
      // Refresh before the next five-minute tick, allowing for scheduling jitter.
      if (await this.repo.cacheReadyThrough([market, spotlight], Date.now() + 330000))
        return { skipped: true };
      const rows = await this.provider.previewData(date);
      return await this.savePreviews(date, upcoming, rows, previewSeconds(active));
    } finally {
      await this.maintenance('unlock', () => this.repo.unlock(lock));
    }
  }

  /** Reuse one range read for the seven consecutive program dates, skipping empty days. */
  async prepareWeekPreviews(dates: string[], fixtures: Fixture[], visited = true) {
    if (!this.provider.previewRange) return { skipped: true };
    const active = dates
      .map((date) => ({
        date,
        upcoming: fixtures.filter((f) => f.sourceDate === date && isUpcoming(f)),
      }))
      .filter((day) => day.upcoming.length);
    if (!active.length) return { skipped: true };
    const lock = 'program-prewarm:week-previews:' + this.scope();
    if (!(await this.repo.lock(lock))) return { skipped: true };
    try {
      await this.repo.extendLock(lock, 16 * 60);
      const keys = active.flatMap(({ date }) => [this.marketKey(date, 1), this.spotlightKey(date)]);
      if (await this.repo.cacheReadyThrough(keys, Date.now() + 330000)) return { skipped: true };
      const rows = await this.provider.previewRange(dates[0], dates.length);
      const report = { days: 0, fixtures: 0, incomplete: 0 };
      for (const { date, upcoming } of active) {
        const saved = await this.savePreviews(
          date,
          upcoming,
          rows.filter((r) => r.fixture.sourceDate === date),
          previewSeconds(visited),
        );
        if (saved.incomplete) report.incomplete++;
        else {
          report.days++;
          report.fixtures += saved.fixtures;
        }
      }
      return report;
    } finally {
      await this.maintenance('unlock', () => this.repo.unlock(lock));
    }
  }

  private async savePreviews(date: string, upcoming: Fixture[], rows: MatchData[], ttl: number) {
    // Saved fixtures can have a canonical id different from the source id.
    const identity = (f: Fixture) =>
      f.refs.find((r) => r.provider === this.provider.name)?.externalId ?? f.id;
    const ids = new Set(rows.filter((r) => isUpcoming(r.fixture)).map((r) => identity(r.fixture)));
    // Never replace a complete day with a degraded fallback or a missing league.
    if (
      upcoming.some((f) => isUpcoming(f) && !ids.has(identity(f))) ||
      !ids.size ||
      rows.some((r) =>
        [r.availability, r.fixture.availability].some(
          (a) => a?.status === 'partial' || a?.status === 'stale',
        ),
      )
    )
      return { incomplete: true as const };
    const models = spotlightModels(rows);
    const history = packMarketHistory(rows);
    await this.repo.cache(this.marketKey(date, 1), history, ttl);
    await this.repo.cache(this.spotlightKey(date), models, ttl);
    return { fixtures: ids.size };
  }

  private marketHistory(date: string, days: number, knownMiss = false) {
    return this.cached(
      this.marketKey(date, days),
      previewTTL,
      async () => {
        if (days > 1) {
          if (!this.provider.previewRange)
            throw new ServiceError(
              'RANGE_UNSUPPORTED',
              'Deze databron ondersteunt nog geen meerdaagse combi.',
            );
          return packMarketHistory(await this.provider.previewRange(date, days));
        }
        if (this.provider.previewData)
          return packMarketHistory(await this.provider.previewData(date));
        const rows: MatchData[] = [];
        for (const fixture of (await this.fixtures(date)).slice(0, 10)) {
          const data = await this.data(fixture.id);
          if (data) rows.push(data);
        }
        return packMarketHistory(rows);
      },
      'provider_cache',
      knownMiss,
    );
  }
  /**
   * Several days are put together from the separately stored days, which the scheduled task
   * keeps ready for a week. Only days without a stored history are calculated here.
   */
  private async marketMatches(date: string, days: number, knownMiss = false) {
    if (days === 1) return unpackMarketHistory(await this.marketHistory(date, 1, knownMiss));
    const dates = Array.from({ length: days }, (_, i) =>
      new Date(Date.parse(date) + i * 86400000).toISOString().slice(0, 10),
    );
    const ready = await measurePhase('cache_read', () =>
      Promise.all(
        dates.map(async (day) => {
          const [history, fixtures] = await Promise.all([
            this.repo.cached<MarketHistory>(this.marketKey(day, 1)).catch(() => null),
            this.repo.cached<Fixture[]>(this.fixturesKey(day)).catch(() => null),
          ]);
          if (history) return unpackMarketHistory(history);
          // A day without coming matches has nothing to prepare.
          return Array.isArray(fixtures) && !fixtures.some((f) => isUpcoming(f)) ? [] : null;
        }),
      ),
    );
    const first = ready.indexOf(null);
    if (first >= 0) {
      const span = ready.lastIndexOf(null) - first + 1;
      const rows = unpackMarketHistory(await this.marketHistory(dates[first], span));
      for (let i = first; i < first + span; i++)
        ready[i] ??= rows.filter(
          ({ fixture: f }) => (f.sourceDate ?? f.kickoff.slice(0, 10)) === dates[i],
        );
    }
    // The order of one calculation over all days: per competition, then by kickoff.
    const order = (m: MatchData) => divisions.indexOf(fixtureDivision(m.fixture));
    return ready.flatMap((matches) => matches ?? []).sort((a, b) => order(a) - order(b));
  }
  async markets(date: string, window: number, days = 1, minimumRate = 100) {
    const matches = await this.marketMatches(date, days);
    const odds = await (
      matches.some((m) => isUpcoming(m.fixture))
        ? getOdds(
            this,
            undefined,
            matches.map((m) => m.fixture).filter((f) => isUpcoming(f)),
          )
        : Promise.resolve({
            source: 'Geen pre-matchodds nodig',
            kind: 'snapshot' as const,
            fetchedAt: new Date().toISOString(),
            quotes: [],
            message: 'Geen komende wedstrijden.',
          })
    ).catch(() => ({
      source: 'Geen odds beschikbaar',
      kind: 'snapshot' as const,
      fetchedAt: new Date().toISOString(),
      quotes: [],
      message:
        'Bookmakerodds zijn tijdelijk niet beschikbaar. Historische selecties blijven zichtbaar.',
    }));
    return buildMarkets(matches, odds, window, Date.now(), minimumRate);
  }
  // Read only prepared entries in parallel. On a history miss, let the program
  // rule out an empty day before acquiring a lock or invoking any providers.
  private async previewWithOdds<H, T extends { fixture: Fixture }>(
    date: string,
    days: number,
    key: string,
    load: (knownMiss: boolean) => Promise<T[]>,
    unpack: (history: H) => T[],
  ) {
    const upcoming = (rows: Fixture[]) => rows.filter((f) => isUpcoming(f));
    const prices = (rows: Fixture[]) => getOdds(this, undefined, rows).catch(() => null);
    let started: { fixtures: Fixture[]; odds: ReturnType<typeof prices> } | undefined;
    const history = async (): Promise<T[]> => {
      if (days !== 1 || !this.repo.cached) return load(false);
      const program = this.repo.cached<Fixture[]>(this.fixturesKey(date)).catch(() => null);
      const prepared = measurePhase('cache_read', () => this.repo.cached<H>(key));
      const first = await Promise.race([
        program.then((rows) => ({ rows })),
        prepared.then((value) => ({ value })),
      ]);
      if ('value' in first && first.value !== null) {
        countTiming('cache_hit');
        return unpack(first.value);
      }
      const rows = await program;
      if (Array.isArray(rows) && !rows.length) {
        countTiming('cache_hit');
        return [];
      }
      if (Array.isArray(rows) && !process.env.ODDS_API_KEY?.trim()) {
        const fixtures = upcoming(rows);
        if (fixtures.length) started = { fixtures, odds: prices(fixtures) };
      }
      const value = await prepared;
      if (value !== null) countTiming('cache_hit');
      return value !== null ? unpack(value) : load(true);
    };
    const matches = await history();
    const fixtures = upcoming(matches.map((m) => m.fixture));
    if (!fixtures.length)
      return {
        matches,
        odds: {
          source: 'Geen pre-matchodds nodig',
          kind: 'snapshot' as const,
          fetchedAt: new Date().toISOString(),
          quotes: [],
          message: 'Geen komende wedstrijden.',
        },
      };
    const early = started;
    const same =
      early &&
      fixtures.length === early.fixtures.length &&
      fixtures.every((f) =>
        early.fixtures.some(
          (other) =>
            f.kickoff === other.kickoff &&
            f.home.name === other.home.name &&
            f.away.name === other.away.name &&
            f.league.name === other.league.name,
        ),
      );
    const odds = await (same ? early.odds : prices(fixtures));
    return {
      matches,
      odds: odds ?? {
        source: 'Geen odds beschikbaar',
        kind: 'snapshot' as const,
        fetchedAt: new Date().toISOString(),
        quotes: [],
        message: 'Bookmakerodds zijn tijdelijk niet beschikbaar. Modelkansen blijven zichtbaar.',
      },
    };
  }
  async oddsBoard(date: string, days = 1) {
    const { matches, odds } = await this.previewWithOdds<MarketHistory, MatchData>(
      date,
      days,
      this.marketKey(date, days),
      (miss) => this.marketMatches(date, days, miss),
      unpackMarketHistory,
    );
    return buildOddsBoard(matches, odds);
  }
  /**
   * `adjust` may replace model probabilities before the cards are chosen (Pro). The
   * cached match history itself is shared by both models.
   */
  async spotlight(
    date: string,
    adjust?: (
      matches: Parameters<typeof buildSpotlight>[0],
    ) => Promise<Parameters<typeof buildSpotlight>[0]>,
  ) {
    const history = (knownMiss: boolean) =>
      this.cached(
        this.spotlightKey(date),
        previewTTL,
        async () => {
          if (this.provider.previewData)
            return spotlightModels(await this.provider.previewData(date));
          const results = [];
          for (const fixture of (await this.fixtures(date)).slice(0, 10)) {
            const result = await this.analysis(fixture.id);
            if (result)
              results.push({
                fixture: result.data.fixture,
                probabilities: result.probabilities,
                homeSamples: result.analysis.home[2].available,
                awaySamples: result.analysis.away[2].available,
              });
          }
          return results;
        },
        'provider_cache',
        knownMiss,
      );
    const { matches, odds } = await this.previewWithOdds<
      SpotlightMatches,
      SpotlightMatches[number]
    >(date, 1, this.spotlightKey(date), history, (rows) => rows);
    return buildSpotlight(adjust ? await adjust(matches) : matches, odds);
  }
  async sync(id: string) {
    const f = await this.fixture(id);
    if (!f) return null;
    if (f.status !== 'finished')
      return {
        fixture: f,
        statisticsSynced: false,
        message: 'Statistieken worden pas na afloop permanent opgeslagen.',
      };
    return this.cached(`${this.scope()}:sync:${id}`, 86400, async () => {
      const existing = await this.repo.stats(
        id,
        this.provider.statisticsProvider ?? this.provider.name,
      );
      const statistics = existing ?? (await this.provider.statistics(f));
      const updated = { ...f, statistics };
      await this.repo.saveFixture(updated);
      await this.repo.saveStats(updated, this.provider.statisticsProvider ?? this.provider.name);
      if ((await this.repo.events(id, this.provider.name)) === null)
        await this.repo.saveEvents(id, this.provider.name, await this.provider.events(this.ext(f)));
      const { error } = await this.repo.db
        .from('analysis_results')
        .delete()
        .like('cache_key', `${this.scope()}:analysis:%`);
      if (error) throw error;
      return { fixture: updated, statisticsSynced: statistics !== null };
    });
  }
}

const previewTTL = 900;
type SpotlightMatches = Parameters<typeof buildSpotlight>[0];
function spotlightModels(rows: MatchData[]) {
  return rows.map((data) => {
    const analysis = analyze(data);
    return {
      fixture: data.fixture,
      availability: data.availability,
      probabilities: probabilities(data, analysis),
      homeSamples: analysis.home[2].available,
      awaySamples: analysis.away[2].available,
    };
  });
}
