import { usePageActive } from './RetainedPage';
import { startScreenTiming, useResultTiming } from '../lib/screen-timing';
import { useEffect, useMemo, useState } from 'react';
import { ChevronRight, Clock3, ListFilter } from 'lucide-react';
import { api, isDemo } from '../api';
import type { OddsBoardMarket, OddsBoardReport } from '../analysis/odds-board';
import { pricedMarkets, type PricedMarket } from '../analysis/bet-evidence';
import type { OddsQuote } from '../domain/spotlight';
import type { ModelV2Estimates } from '../../server/model-v2/estimates';
import { today } from '../demo/data';
import { t, tr, locale } from '../i18n';
import { isProMarket, proProbability } from '../analysis/pro';
import { useProComparison, useModelChoice } from '../lib/model-choice';
import DataNotice from './DataNotice';
import RefreshButton from './RefreshButton';
import { setSharedDate, sharedDate, useSharedDate } from '../lib/shared-date';
import DayPicker from './DayPicker';
import ChampionsCalendar, { championsLeague, useChampionsDay } from './ChampionsCalendar';
import { Badge, ErrorBox, Shimmer, time } from './ui';
import './OddsPage.css';

function newestQuote(quotes: OddsQuote[], bookmaker: string) {
  const observedTime = (quote: OddsQuote) => {
    const value = Date.parse(quote.observedAt ?? quote.updatedAt ?? '');
    return Number.isFinite(value) ? value : -Infinity;
  };
  return quotes
    .filter((quote) => quote.bookmaker === bookmaker)
    .sort((a, b) => observedTime(b) - observedTime(a))[0];
}
const addDays = (day: string, n: number) =>
  new Date(Date.parse(`${day}T12:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
const decimal = (value: number) =>
  value.toLocaleString(locale(), { minimumFractionDigits: 2, maximumFractionDigits: 2 });
type Sort = 'edge' | 'probability' | 'kickoff';
export type OddsRow = {
  fixture: OddsBoardReport['matches'][number]['fixture'];
  market: OddsBoardMarket;
  quote: OddsQuote | undefined;
  /** Probability in percent from the chosen model, or null. */
  probability: number | null;
  /** Which model produced `probability`. */
  source: 'current' | 'v2';
  pro: number | null;
  currentProbability: number | null;
  /** Bookmaker odd relative to the model odd: decimal × p − 1, or null. */
  edge: number | null;
  /** False for a snapshot or a feed price older than 15 minutes: check the price. */
  recent: boolean;
};

/** Builds the visible rows; exported for tests. */
export function oddsRows(
  report: OddsBoardReport,
  options: {
    market: PricedMarket;
    book: string | undefined;
    showMissing: boolean;
    now: number;
    model: 'current' | 'v2';
    estimates: ModelV2Estimates | null;
    league: string;
    sort: Sort;
    feed: boolean;
  },
): OddsRow[] {
  const usesV2 = options.model === 'v2';
  const rows: OddsRow[] = [];
  for (const { fixture, markets } of report.matches) {
    if (fixture.kickoffKnown === false || Date.parse(fixture.kickoff) <= options.now) continue;
    if (options.league !== 'all' && fixture.league.name !== options.league) continue;
    const market = markets.find((m) => m.key === options.market);
    if (!market) continue;
    const quote = options.book ? newestQuote(market.quotes, options.book) : undefined;
    if (!quote && !options.showMissing && options.book) continue;
    const v2Probability = proProbability(options.estimates, fixture.id, options.market);
    const probability = usesV2 && v2Probability !== null ? v2Probability : market.probability;
    rows.push({
      fixture,
      market,
      quote,
      probability,
      source: usesV2 && v2Probability !== null ? 'v2' : 'current',
      pro: v2Probability,
      currentProbability: market.probability,
      edge: probability !== null && quote ? quote.decimal * (probability / 100) - 1 : null,
      recent: (() => {
        const observed = Date.parse(quote?.observedAt ?? quote?.updatedAt ?? '');
        const age = options.now - observed;
        return options.feed && Number.isFinite(age) && age >= 0 && age <= 900000;
      })(),
    });
  }
  const by = {
    edge: (a: OddsRow, b: OddsRow) => (b.edge ?? -Infinity) - (a.edge ?? -Infinity),
    probability: (a: OddsRow, b: OddsRow) => (b.probability ?? -1) - (a.probability ?? -1),
    kickoff: () => 0,
  }[options.sort];
  return rows.sort(
    (a, b) =>
      by(a, b) ||
      a.fixture.kickoff.localeCompare(b.fixture.kickoff) ||
      a.fixture.id.localeCompare(b.fixture.id),
  );
}
const percent = (value: number | null) => (value === null ? '—' : `${value.toFixed(0)}%`);
const edgeText = (edge: number | null) =>
  edge === null ? '—' : `${edge >= 0 ? '+' : '−'}${Math.abs(edge * 100).toFixed(0)}%`;

export default function OddsPage({ navigate }: { navigate: (path: string) => void }) {
  const pageActive = usePageActive();
  const start = today();
  const last = addDays(start, 13);
  // CL list prices can be posted weeks before kickoff. Keep the 14-day domestic limit.
  const fit = (day: string) => (day < start ? start : isDemo && day > last ? last : day);
  const [date, setDate] = useState(() => fit(sharedDate()));
  const [market, setMarket] = useState<PricedMarket>('over25');
  const [sort, setSort] = useState<Sort>('edge');
  const [league, setLeague] = useState('all');
  const [chosenBook, setBook] = useState('');
  const [showMissing, setShowMissing] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [source, setSource] = useState<{ key: string; report: OddsBoardReport } | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const [now, setNow] = useState(Date.now());
  const model = useModelChoice();
  const compare = !isDemo && isProMarket(market);
  const key = date;
  const domesticRange = date <= last;
  const champions = useChampionsDay(date, pageActive && !isDemo, retry);
  const upcoming =
    champions?.matches.filter(
      (m) => m.status === 'scheduled' && m.kickoff && Date.parse(m.kickoff) > now,
    ) ?? [];
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    if (!domesticRange) return;
    const controller = new AbortController();
    setLoading(true);
    setError('');
    api
      .oddsBoard(date, 1, controller.signal, retry > 0)
      .then((report) => {
        if (!controller.signal.aborted) setSource({ key, report });
      })
      .catch((cause) => {
        if (!controller.signal.aborted) setError(cause.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [date, retry, key, domesticRange]);
  const estimates = useProComparison(pageActive && domesticRange && compare ? date : null, retry);
  const proText = (row: OddsRow) => (estimates === undefined ? '…' : percent(row.pro));
  const report = source?.key === key ? source.report : null;
  const books = useMemo(
    () =>
      [
        ...new Set(
          report?.matches.flatMap((match) =>
            match.markets.flatMap((item) => item.quotes.map((q) => q.bookmaker)),
          ) ?? [],
        ),
      ].sort((a, b) => a.localeCompare(b, locale())),
    [report],
  );
  const book = books.includes(chosenBook)
    ? chosenBook
    : books.includes('Unibet België')
      ? 'Unibet België'
      : books[0];
  const leagues = useMemo(() => {
    const counts = new Map<string, number>();
    for (const { fixture } of report?.matches ?? [])
      if (fixture.kickoffKnown !== false && Date.parse(fixture.kickoff) > now)
        counts.set(fixture.league.name, (counts.get(fixture.league.name) ?? 0) + 1);
    return [...counts];
  }, [report, now]);
  const choices: [string, number][] = upcoming.length
    ? [[championsLeague.name, upcoming.length], ...leagues]
    : leagues;
  const filter = choices.some(([name]) => name === league) ? league : 'all';
  const showChampions = filter === 'all' || filter === championsLeague.name;
  const showDomestic =
    domesticRange &&
    filter !== championsLeague.name &&
    !(report && !leagues.length && upcoming.length);
  const rows =
    report && showDomestic
      ? oddsRows(report, {
          market,
          book,
          showMissing,
          now,
          model,
          estimates: estimates ?? null,
          league: filter,
          sort,
          feed: report.odds.kind === 'feed',
        })
      : [];
  const active = rows.find((row) => row.fixture.id === selected) ?? rows[0];

  useResultTiming(
    'odds-board',
    date,
    domesticRange ? !!report && !error : champions?.status === 'ready',
  );
  const applyDate = (day: string) => {
    if (!day || day === date) return;
    setDate(day);
    setRetry(0);
    setLeague('all');
    setSelected(null);
  };
  const pick = (day: string) => {
    if (!day || day === date) return;
    startScreenTiming();
    applyDate(day);
    setSharedDate(day);
  };
  // Keep the old day while detached. Reset local filters and loading state
  // before committing the newly active page, so no previous day flashes.
  const shared = useSharedDate();
  if (pageActive) applyDate(fit(shared));
  return (
    <div className="odds-page petrol-odds">
      <div className="petrol-heading">
        <div>
          <h1>{t('Odds & kansen')}</h1>
          <p>
            {!domesticRange
              ? t('Vanaf 14 dagen vooruit tonen we alleen Champions League-prijzen.')
              : !showDomestic
                ? t('Unibet België · 1/X/2')
                : report
                  ? tr('{0} · prijzen opgehaald {1}', [
                      t(book ?? report.odds.source),
                      new Date(report.odds.fetchedAt).toLocaleString(locale(), {
                        dateStyle: 'medium',
                        timeStyle: 'short',
                      }),
                    ])
                  : t('Prijzen laden…')}
          </p>
        </div>
        <div className="petrol-heading-actions">
          <RefreshButton
            label="Odds en kansen bijwerken"
            loading={(showDomestic && loading) || (!domesticRange && !champions)}
            onClick={() => setRetry((n) => n + 1)}
          />
        </div>
      </div>
      <div className="filters odds-days">
        <DayPicker
          date={date}
          label={t('Kies een andere dag')}
          min={start}
          max={isDemo ? last : undefined}
          onChange={pick}
        />
      </div>

      {choices.length > 1 && (
        <div className="petrol-chips" role="group" aria-label={t('Competitie')}>
          <button
            type="button"
            aria-pressed={filter === 'all'}
            className={filter === 'all' ? 'active' : undefined}
            onClick={() => setLeague('all')}
          >
            {t('Alle')} <span>{choices.reduce((s, [, n]) => s + n, 0)}</span>
          </button>
          {choices.map(([name, count]) => (
            <button
              key={name}
              type="button"
              aria-pressed={filter === name}
              className={filter === name ? 'active' : undefined}
              onClick={() => setLeague(name)}
            >
              {t(name)} <span>{count}</span>
            </button>
          ))}
        </div>
      )}

      {showDomestic && error && report && (
        <p role="alert" className="odds-board-error">
          {t(error)} {t('De eerder geladen gegevens blijven zichtbaar.')}
        </p>
      )}
      {showDomestic &&
        !report &&
        (error ? (
          <ErrorBox message={error} retry={() => setRetry((n) => n + 1)} />
        ) : (
          <OddsRowsSkeleton />
        ))}
      {showDomestic && report && (
        <>
          <DataNotice items={report.availability} />
          {isDemo && (
            <p className="demo-note">{t('Demo: fictieve historie, geen Unibet-prijzen.')}</p>
          )}
          {compare ? (
            <p className="petrol-model-note" role="status">
              {model === 'v2'
                ? t('Pro bepaalt het voordeel. Ontbreekt Pro, dan telt Basis.')
                : t('Basis bepaalt het voordeel. Pro staat er ter vergelijking.')}
              {estimates === null && ' ' + t('Pro is tijdelijk niet beschikbaar.')}
            </p>
          ) : (
            model === 'v2' && (
              <p className="petrol-model-note">
                {t(
                  'Pro rekent voor beide teams scoren, meer dan 1,5 en meer dan 2,5 goals. Voor deze markt zie je Basis.',
                )}
              </p>
            )
          )}
          <div className="petrol-odds-layout">
            <section
              className={`petrol-card petrol-odds-list${compare ? ' comparing' : ''}`}
              aria-label={t('Wedstrijden')}
            >
              <div className="petrol-odds-controls">
                <label>
                  {t('Markt')}
                  <select
                    aria-label={t('Oddsenmarkt')}
                    value={market}
                    onChange={(event) => setMarket(event.target.value as PricedMarket)}
                  >
                    {(Object.entries(pricedMarkets) as [PricedMarket, string][]).map(
                      ([value, label]) => (
                        <option key={value} value={value}>
                          {t(label)}
                        </option>
                      ),
                    )}
                  </select>
                </label>
                <label>
                  {t('Sorteer')}
                  <select
                    aria-label={t('Sortering')}
                    value={sort}
                    onChange={(event) => setSort(event.target.value as Sort)}
                  >
                    <option value="edge">{t('Voordeel')}</option>
                    <option value="probability">{t('Modelkans')}</option>
                    <option value="kickoff">{t('Aftrap')}</option>
                  </select>
                </label>
                {books.length > 1 && (
                  <label>
                    {t('Bookmaker')}
                    <select
                      aria-label={t('Oddsbookmaker')}
                      value={book}
                      onChange={(event) => setBook(event.target.value)}
                    >
                      {books.map((name) => (
                        <option key={name} value={name}>
                          {t(name)}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                {books.length > 0 && (
                  <label className="petrol-check">
                    <input
                      type="checkbox"
                      checked={showMissing}
                      onChange={(event) => setShowMissing(event.target.checked)}
                    />
                    {t('Toon ook zonder odd')}
                  </label>
                )}
              </div>
              {rows.length === 0 ? (
                <div className="empty-state">
                  <ListFilter size={25} />
                  <h3>{t('Geen passende markten')}</h3>
                  <p>{t('Kies een andere dag, markt, competitie of bookmaker.')}</p>
                </div>
              ) : (
                <>
                  <div className="petrol-odds-head" aria-hidden="true">
                    <span>{t('Tijd')}</span>
                    <span>{tr('Wedstrijden ({0})', [rows.length])}</span>
                    {compare ? (
                      <span className="model-pair">
                        <b className={model === 'current' ? 'leading' : ''}>{t('Basis')}</b>
                        <b className={model === 'v2' ? 'leading' : ''}>{t('Pro')}</b>
                      </span>
                    ) : (
                      <span>{t('Basis')}</span>
                    )}
                    <span>{t('Odd')}</span>
                    <span>{t('Voordeel')}</span>
                  </div>
                  {rows.some((row) => row.quote && !row.recent) && (
                    // One explanation for the clock marks, instead of a label in every price box.
                    <p className="petrol-snapshot-note">
                      <Clock3 size={14} aria-hidden="true" />
                      <span>
                        {t(
                          'Prijzen met een klokje zijn momentopnames uit een bronbestand; het tijdstip is onbekend. Controleer de prijs bij de bookmaker.',
                        )}
                      </span>
                    </p>
                  )}
                  <ul className="petrol-odds-rows">
                    {rows.map((row, index) => {
                      const newLeague =
                        index === 0 ||
                        rows[index - 1].fixture.league.name !== row.fixture.league.name;
                      const isActive = active?.fixture.id === row.fixture.id;
                      const positive = row.edge !== null && row.edge > 0;
                      return (
                        <li key={row.fixture.id}>
                          <button
                            type="button"
                            className={`petrol-odds-row${isActive ? ' active' : ''}${positive ? ' positive' : ''}`}
                            aria-pressed={isActive}
                            aria-label={tr(
                              '{0} tegen {1}, {2}: modelkans {3}, odd {4}, voordeel {5}',
                              [
                                row.fixture.home.name,
                                row.fixture.away.name,
                                time(row.fixture.kickoff),
                                compare
                                  ? tr('Basis {0}, Pro {1}, voordeel volgens {2}', [
                                      percent(row.currentProbability),
                                      proText(row),
                                      t(row.source === 'v2' ? 'Pro' : 'Basis'),
                                    ])
                                  : percent(row.probability),
                                row.quote ? decimal(row.quote.decimal) : '—',
                                edgeText(row.edge),
                              ],
                            )}
                            onClick={() => {
                              setSelected(row.fixture.id);
                              if (window.matchMedia('(max-width: 1050px)').matches)
                                navigate(`/match/${row.fixture.id}`);
                            }}
                          >
                            <span className="petrol-time">{time(row.fixture.kickoff)}</span>
                            <span className="petrol-teams">
                              <small className={newLeague ? undefined : 'petrol-league-repeat'}>
                                {t(row.fixture.league.name)}
                              </small>
                              <span>
                                <Badge team={row.fixture.home} size="small" />
                                {t(row.fixture.home.name)}
                              </span>
                              <span>
                                <Badge team={row.fixture.away} size="small" />
                                {t(row.fixture.away.name)}
                              </span>
                            </span>
                            {compare ? (
                              <span className="model-pair">
                                <span className={row.source === 'current' ? 'leading' : ''}>
                                  {percent(row.currentProbability)}
                                </span>
                                <span className={row.source === 'v2' ? 'leading' : ''}>
                                  {proText(row)}
                                </span>
                              </span>
                            ) : (
                              <span className="petrol-prob">
                                <strong>{percent(row.probability)}</strong>
                                <span className="petrol-bar">
                                  <span style={{ width: `${row.probability ?? 0}%` }} />
                                </span>
                              </span>
                            )}
                            <span className={`petrol-odd${row.quote ? '' : ' missing'}`}>
                              {row.quote ? decimal(row.quote.decimal) : '—'}
                              {row.quote && !row.recent && (
                                <small
                                  className="petrol-snapshot"
                                  title={t('Momentopname · tijdstip onbekend')}
                                >
                                  <Clock3 size={11} aria-hidden="true" />
                                  <span className="sr-only">{t('momentopname')}</span>
                                </small>
                              )}
                            </span>
                            <span className={positive ? 'petrol-edge positive' : 'petrol-edge'}>
                              {edgeText(row.edge)}
                            </span>
                            <ChevronRight size={16} aria-hidden="true" className="petrol-chevron" />
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </>
              )}
            </section>
            {active && (
              <OddsDetail row={active} market={market} navigate={navigate} comparing={compare} />
            )}
          </div>
          {report.blockedFixtures > 0 && (
            <p className="spotlight-note" role="status">
              {tr('{0} wedstrijden met onvolledige of verouderde historie zijn niet ingedeeld.', [
                report.blockedFixtures,
              ])}
            </p>
          )}
          <p className="petrol-footnote">
            {t(
              'Modelkansen zijn schattingen, geen zekerheid. Controleer een prijs altijd bij de bookmaker.',
            )}
          </p>
        </>
      )}
      {showChampions && champions && (
        <ChampionsCalendar
          day={{ ...champions, matches: upcoming }}
          date={date}
          team=""
          now={now}
          retry={retry}
          initialTab="odds"
        />
      )}
      {!domesticRange &&
        (!champions ? (
          <p role="status">{t('Europese kalender laden…')}</p>
        ) : champions.status === 'disabled' ? (
          <p role="status">{t('De Europese kalender is tijdelijk niet beschikbaar.')}</p>
        ) : champions.status === 'ready' && !upcoming.length ? (
          <p role="status">{t('Geen komende Champions League-wedstrijden op deze dag.')}</p>
        ) : null)}
    </div>
  );
}

function OddsDetail({
  row,
  market,
  navigate,
  comparing,
}: {
  row: OddsRow;
  market: PricedMarket;
  navigate: (path: string) => void;
  comparing: boolean;
}) {
  const { fixture, quote, probability, edge } = row;
  const fair = probability ? 100 / probability : null;
  const date = new Date(fixture.kickoff).toLocaleDateString(locale(), {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });
  const recent = [
    [fixture.home.name, row.market.homeRecent],
    [fixture.away.name, row.market.awayRecent],
  ] as const;
  return (
    <aside className="petrol-card petrol-detail" aria-label={t('Wedstrijdanalyse')}>
      <div className="petrol-detail-head">
        <span className="petrol-eyebrow">{t('WEDSTRIJDANALYSE')}</span>
        <div className="petrol-detail-teams">
          {/* Logos share one row and names the next, so a long name never lifts a logo. */}
          <span className="petrol-detail-team home">
            <Badge team={fixture.home} size="large" />
            <span className="petrol-detail-name">{t(fixture.home.name)}</span>
          </span>
          <strong>{time(fixture.kickoff)}</strong>
          <span className="petrol-detail-team away">
            <Badge team={fixture.away} size="large" />
            <span className="petrol-detail-name">{t(fixture.away.name)}</span>
          </span>
        </div>
        <small>
          {t(fixture.league.name)} · {date}
        </small>
      </div>
      <div className="petrol-detail-body">
        <h2>{t(pricedMarkets[market])}</h2>
        <div className="petrol-tiles">
          <div className="tint">
            <span>{t(row.source === 'v2' ? 'Pro' : 'Basis')}</span>
            <strong>{percent(probability)}</strong>
          </div>
          <div>
            <span>{t('Modelodd')}</span>
            <strong>{fair ? decimal(fair) : '—'}</strong>
          </div>
          <div>
            <span>{t('Bookmaker')}</span>
            <strong>{quote ? decimal(quote.decimal) : '—'}</strong>
            {quote && <small title={t(quote.bookmaker)}>{t(quote.bookmaker)}</small>}
          </div>
        </div>
        {quote && !row.recent && (
          <p className="petrol-caution" role="note">
            {tr('{0} · momentopname, controleer prijs', [t(quote.bookmaker)])}
          </p>
        )}
        <p className="petrol-explain">
          {edge === null
            ? t('Nog geen prijs om te vergelijken.')
            : edge > 0
              ? tr('{0} betaalt {1} meer dan de modelodd.', [
                  t(quote!.bookmaker),
                  `${(edge * 100).toFixed(0)}%`,
                ])
              : tr('{0} betaalt {1} minder dan de modelodd: geen voordeel.', [
                  t(quote!.bookmaker),
                  `${Math.abs(edge * 100).toFixed(0)}%`,
                ])}{' '}
          {comparing && row.currentProbability !== null && row.pro !== null
            ? tr('Pro − Basis: {0} procentpunt.', [
                (row.pro - row.currentProbability).toLocaleString(locale(), {
                  maximumFractionDigits: 1,
                  signDisplay: 'exceptZero',
                }),
              ])
            : tr('Betrouwbaarheid: {0}.', [t(row.market.confidence.toLowerCase())])}
        </p>
        <div className="petrol-recent">
          <h3>
            {tr('Laatste {0} wedstrijden', [
              Math.max(row.market.homeRecent.total, row.market.awayRecent.total),
            ])}
          </h3>
          {recent.map(([name, frequency]) => (
            <div key={name}>
              <span>
                <span>{t(name)}</span>
                <strong>
                  {frequency.successes} / {frequency.total}
                </strong>
              </span>
              <span className="petrol-bar">
                <span
                  style={{
                    width: `${frequency.total ? (frequency.successes / frequency.total) * 100 : 0}%`,
                  }}
                />
              </span>
            </div>
          ))}
          <small>{t('Zo vaak kwam deze uitkomst voor in de recente duels van elke ploeg.')}</small>
        </div>
        <button
          type="button"
          className="petrol-primary"
          onClick={() => navigate(`/match/${fixture.id}`)}
        >
          {t('Volledige analyse')}
        </button>
      </div>
    </aside>
  );
}

/** Odds rows in their final shape while the board loads. */
function OddsRowsSkeleton() {
  return (
    <div className="petrol-odds-layout odds-skeleton" role="status" aria-label={t('Odds laden…')}>
      <section className="petrol-card petrol-odds-list" aria-hidden="true">
        <ul className="petrol-odds-rows">
          {[0, 1, 2, 3, 4].map((row) => (
            <li key={row}>
              <div className="petrol-odds-row skeleton-row">
                <span className="petrol-time">
                  <Shimmer text="00:00" />
                </span>
                <span className="petrol-teams">
                  <small>
                    <Shimmer text="Premier League" />
                  </small>
                  <span>
                    <Shimmer text="Manchester City" />
                  </span>
                  <span>
                    <Shimmer text="Brighton" />
                  </span>
                </span>
                <span className="petrol-prob">
                  <strong>
                    <Shimmer text="00%" />
                  </strong>
                  <span className="petrol-bar" />
                </span>
                <span className="petrol-odd">
                  <Shimmer text="0.00" />
                </span>
                <span className="petrol-edge">
                  <Shimmer text="+0.0%" />
                </span>
              </div>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
