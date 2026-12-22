import { usePageActive } from './RetainedPage';
import { startScreenTiming, useResultTiming } from '../lib/screen-timing';
import RefreshButton from './RefreshButton';
import DataNotice from './DataNotice';
import FixtureFilters from './FixtureFilters';
import FixtureRow, { hasStarted } from './FixtureRow';
import ChampionsCalendar, {
  championsLeague,
  championsFilterTeams,
  useChampionsDay,
} from './ChampionsCalendar';
import EmptyFixtures from './EmptyFixtures';
import { t, locale, tr } from '../i18n';
import ComboHistory from './ComboHistory';
import { useComboHistory } from './useComboHistory';
import { programPrices } from '../analysis/program-prices';
import type { OddsSnapshot } from '../domain/spotlight';
import ComboFinder from './ComboFinder';
import { DayRecap } from './Recap';
import { isUpcoming } from '../analysis/recap';
import Spotlight from './Spotlight';
import { Fragment, useEffect, useRef, useState } from 'react';
import {
  CalendarDays,
  Trophy,
  ShieldCheck,
  Sparkles,
  ArrowRight,
  Info,
  TrendingUp,
  Database,
  Check,
  FlaskConical,
  Layers3,
} from 'lucide-react';
import { api, isDemo } from '../api';
import type { Fixture } from '../domain/models';
import { today } from '../demo/data';
import { setSharedDate, sharedDate, useSharedDate } from '../lib/shared-date';
import { SectionTitle, ErrorBox, dateLabel, Shimmer, SkeletonFixtureRow } from './ui';
export default function Dashboard({ navigate }: { navigate: (s: string) => void }) {
  const pageActive = usePageActive();
  const archive = useComboHistory();
  const loadedDate = useRef('');
  const [refreshing, setRefreshing] = useState(false);
  const [date, setDate] = useState(sharedDate),
    [team, setTeam] = useState(''),
    [league, setLeague] = useState('all');
  const [fixtures, setFixtures] = useState<Fixture[]>([]),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(''),
    [retry, setRetry] = useState(0),
    [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(t);
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    setLoading(loadedDate.current !== date);
    setRefreshing(true);
    setError('');
    api
      .program(date, controller.signal, retry > 0)
      .then(({ fixtures: f, prices }) => {
        if (!controller.signal.aborted) {
          loadedDate.current = date;
          setFixtures(f);
          // Stored prices arrive with the list. A complete set needs no separate odds request.
          if (prices) {
            setOdds((current) =>
              current?.date === date && !current.stored
                ? current
                : { date, report: prices.report, stored: true },
            );
            setStoredComplete(prices.complete ? date : '');
          } else setStoredComplete('');
        }
      })
      .catch((e) => {
        if (!controller.signal.aborted) setError(e.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
          setRefreshing(false);
        }
      });
    return () => controller.abort();
  }, [date, retry]);
  const champions = useChampionsDay(date, !isDemo && pageActive, retry);
  const championsOnly = league === championsLeague.id;
  const championsTeam = team.startsWith('cl:');
  const includeChampions = league === 'all' || championsOnly;
  const showChampions = includeChampions && (!team || championsTeam);
  const championsTeams = includeChampions ? championsFilterTeams(champions) : [];
  const hasChampions = !!champions?.matches.length && champions.status !== 'disabled';
  useEffect(() => {
    if (championsOnly && champions && !hasChampions) setLeague('all');
    if (
      championsTeam &&
      champions &&
      !champions.matches.some((m) => team === 'cl:' + m.homeId || team === 'cl:' + m.awayId)
    )
      setTeam('');
  }, [championsOnly, champions, hasChampions, championsTeam, team]);
  const measuredProgram = useRef(false);
  useEffect(() => {
    if (loading || loadedDate.current !== date || measuredProgram.current) return;
    measuredProgram.current = true;
    // One local navigation-to-commit measure, only for documents opened on home.
    // A later visit from another route must not count time spent reading that page.
    // Instrumentation must never prevent the program from being usable.
    try {
      const navigation = performance.getEntriesByType('navigation')[0];
      if (
        navigation &&
        new URL(navigation.name).pathname === '/' &&
        !performance.getEntriesByName('matchday:initial-program', 'measure').length
      ) {
        performance.measure('matchday:initial-program', { start: 0, end: performance.now() });
      }
    } catch {
      // User Timing is optional on older browsers.
    }
  }, [loading, date, fixtures]);
  const leagues = [...new Map(fixtures.map((f) => [f.league.id, f.league])).values()].sort((a, b) =>
    a.name.localeCompare(b.name, locale()),
  );
  const [odds, setOdds] = useState<{
      date: string;
      report: OddsSnapshot;
      stored?: boolean;
    } | null>(null),
    [storedComplete, setStoredComplete] = useState(''),
    [oddsLoading, setOddsLoading] = useState(false),
    [oddsError, setOddsError] = useState(''),
    [oddsRetry, setOddsRetry] = useState(0);
  const hasUpcoming =
    !loading &&
    (!error || loadedDate.current === date) &&
    date >= today() &&
    fixtures.some((f) => isUpcoming(f, now));
  useEffect(() => {
    const c = new AbortController();
    setOddsError('');
    setOddsLoading(false);
    if (!hasUpcoming) return () => c.abort();
    // Complete stored prices came with the list; a manual odds refresh still asks again.
    if (storedComplete === date && oddsRetry === 0) return () => c.abort();
    setOddsLoading(true);
    api
      .programOdds(date, c.signal)
      .then((report) => {
        if (!c.signal.aborted)
          // Keep stored list prices alongside the fresh response. Price selection takes the
          // newest quote per market, so an older stored price never replaces a newer one.
          setOdds((current) =>
            current?.date === date && current.stored
              ? {
                  date,
                  report: { ...report, quotes: [...report.quotes, ...current.report.quotes] },
                }
              : { date, report },
          );
      })
      .catch((e) => {
        if (!c.signal.aborted) setOddsError(e.message);
      })
      .finally(() => {
        if (!c.signal.aborted) setOddsLoading(false);
      });
    return () => c.abort();
  }, [date, hasUpcoming, oddsRetry, storedComplete]);
  const [recoveredDate, setRecoveredDate] = useState('');
  useEffect(() => {
    if (!pageActive || !hasUpcoming || oddsLoading || recoveredDate === date) return;
    const missing =
      oddsError ||
      (odds?.date === date &&
        fixtures.some(
          (f) =>
            isUpcoming(f, now) && Object.keys(programPrices(f, odds.report, now).quotes).length < 3,
        ));
    if (!missing) return;
    const timer = setTimeout(() => {
      setRecoveredDate(date);
      setOddsRetry((n) => n + 1);
    }, 65000);
    return () => clearTimeout(timer);
  }, [pageActive, hasUpcoming, oddsLoading, recoveredDate, date, oddsError, odds, fixtures]);
  const leagueFixtures = fixtures.filter((f) => league === 'all' || f.league.id === league);
  const order = new Map(leagues.map((l, i) => [l.id, i]));
  // Group by competition (in the competition order); the source order stays within a group.
  const filtered = leagueFixtures
    .filter((f) => !team || f.home.id === team || f.away.id === team)
    .map((f, i) => ({ f, i }))
    .sort((a, b) => (order.get(a.f.league.id) ?? 0) - (order.get(b.f.league.id) ?? 0) || a.i - b.i)
    .map(({ f }) => f);
  const calendarOnly =
    showChampions &&
    filtered.length === 0 &&
    !isDemo &&
    (!champions ||
      hasChampions ||
      champions.status === 'unavailable' ||
      champions.status === 'stale');
  // Started and finished matches sit below the ones still to play (source order kept).
  const upcomingRows = filtered.filter((f) => !hasStarted(f, now));
  const startedRows = filtered.filter((f) => hasStarted(f, now));
  const renderRows = (list: typeof filtered) =>
    list.map((f, index) => {
      const showOdds = isUpcoming(f, now);
      const groupStart =
        league === 'all' &&
        leagues.length > 1 &&
        (index === 0 || list[index - 1].league.id !== f.league.id);
      const prices = programPrices(f, odds?.date === date ? odds.report : null, now);
      return (
        <Fragment key={f.id}>
          {groupStart && (
            <div className="league-subheading">
              <span>{t(f.league.name)}</span>
              <small>{t(list.filter((x) => x.league.id === f.league.id).length)}</small>
            </div>
          )}
          <FixtureRow fixture={f} navigate={navigate} now={now}>
            {showOdds && (
              <span
                className={`fixture-odds${!prices.bookmaker && !oddsLoading ? ' no-odds' : ''}${!prices.bookmaker && oddsLoading ? ' is-loading' : ''}`}
                aria-label={t('Wedstrijdodds')}
              >
                {(['home', 'draw', 'away'] as const).map((market, i) => (
                  <span
                    className="fixture-odd"
                    key={market}
                    title={t(['Thuis', 'Gelijk', 'Uit'][i])}
                  >
                    <small>{t(['1', 'X', '2'][i])}</small>
                    <strong>
                      {prices.quotes[market] ? (
                        t(prices.quotes[market]!.decimal.toFixed(2))
                      ) : oddsLoading ? (
                        <Shimmer text="0.00" />
                      ) : (
                        t('—')
                      )}
                    </strong>
                  </span>
                ))}
                <span className="fixture-odds-caption" title={t(prices.detail)}>
                  {t(prices.bookmaker ?? (oddsLoading ? 'Odds laden…' : 'Geen odds beschikbaar'))}
                  {t(prices.bookmaker && prices.snapshot && ' · momentopname')}
                </span>
              </span>
            )}
          </FixtureRow>
        </Fragment>
      );
    });
  // Upcoming rows on this day that still have no complete price set, once loading settled.
  const missingPrices =
    hasUpcoming && !oddsLoading && odds?.date === date
      ? filtered.filter((f) => isUpcoming(f, now) && !programPrices(f, odds.report, now).bookmaker)
          .length
      : 0;
  const ready = !loading && !error && loadedDate.current === date;
  useResultTiming('program', date, ready);
  useResultTiming(
    'program-odds',
    date,
    ready &&
      odds?.date === date &&
      filtered.some((f) => isUpcoming(f, now) && !!programPrices(f, odds.report, now).bookmaker),
  );
  const applyDate = (next: string) => {
    if (!next || next === date) return;
    setDate(next);
    // A manual refresh applies to its own day only; other days reuse valid cached lists.
    setRetry(0);
    setOddsRetry(0);
    setFixtures([]);
    setLoading(true);
    setLeague('all');
    setTeam('');
  };
  const changeDate = (next: string) => {
    if (!next || next === date) return;
    startScreenTiming();
    applyDate(next);
    setSharedDate(next);
  };
  // Keep the old day while detached. Reset local filters and loading state
  // before committing the newly active page, so no previous day flashes.
  const shared = useSharedDate();
  if (pageActive) applyDate(shared);
  return (
    <>
      <div className="page-heading dashboard-heading">
        <div>
          <div className="eyebrow">
            <span className="green-dot" />
            {t(' JOUW VOORSPRONG BEGINT HIER')}
          </div>
          <h1>
            {t('Elke wedstrijd. Meer inzicht')}
            <span>{'.'}</span>
          </h1>
          <p>{t('Ontdek de vorm, herken de trends en duik in de cijfers.')}</p>
        </div>
        <span className="date-pill">
          <CalendarDays size={16} />
          {t(dateLabel(date, true))}
        </span>
      </div>
      <div className="mobile-quick-links">
        <a href="#program">{t('Naar programma')}</a>
        <a
          href="/combis"
          onClick={(e) => {
            e.preventDefault();
            navigate('/combis');
          }}
        >
          {t('Combivoorstellen')}
        </a>
      </div>
      <div className="overview-grid">
        <div className="overview-card">
          <span className="overview-icon">
            <CalendarDays size={20} />
          </span>
          <div>
            <small>{t('Wedstrijden op deze dag')}</small>
            <strong>
              {t(loading ? '—' : fixtures.length)}
              <span>{t('duels')}</span>
            </strong>
          </div>
          <span className="mini-bars">
            <i />
            <i />
            <i />
            <i />
            <i />
          </span>
        </div>
        <div className="overview-card">
          <span className="overview-icon">
            <Trophy size={20} />
          </span>
          <div>
            <small>{t('Ondersteunde competities')}</small>
            <strong>{t(isDemo ? 'Premier League (demo)' : '4 competities')}</strong>
          </div>
        </div>
        <div className="overview-card">
          <span className="overview-icon">
            <ShieldCheck size={20} />
          </span>
          <div>
            <small>{t('Eigen analyse-engine')}</small>
            <strong>
              {'100%'}
              <span>{t('uitlegbaar')}</span>
            </strong>
          </div>
          <span className="small-tag">{t('RULE-BASED')}</span>
        </div>
      </div>
      <div className="feature-banner">
        <div className="feature-copy">
          <span className="feature-tag">
            <Sparkles size={13} />
            {t(' KIJK VERDER DAN DE UITSLAG')}
          </span>
          <h2>
            {t('Het verhaal achter')}
            <br />
            {t('de volgende aftrap.')}
          </h2>
          <p>
            {t('Recente vorm, thuisvoordeel en onderlinge duels.')}
            <br />
            {t('Samengebracht in één heldere analyse.')}
          </p>
          <button
            className="primary-button"
            disabled={!fixtures.length || loading || !!error}
            onClick={() => navigate(`/match/${fixtures[0].id}`)}
          >
            {t('Ontdek een matchanalyse ')}
            <ArrowRight size={17} />
          </button>
        </div>
        <div className="pitch-art" aria-hidden="true">
          <div className="pitch">
            <div className="half-line" />
            <div className="center-circle" />
            <div className="penalty left" />
            <div className="penalty right" />
            {[
              [20, 28],
              [32, 67],
              [43, 42],
              [58, 25],
              [65, 64],
              [81, 44],
            ].map(([x, y], i) => (
              <span
                key={i}
                className={`pitch-player p${i}`}
                style={{ left: `${x}%`, top: `${y}%` }}
              />
            ))}
            <div className="pitch-route" />
          </div>
          <div className="floating-stat">
            <span className="stat-icon">
              <TrendingUp size={19} />
            </span>
            <div>
              <small>{t('Jouw volgende inzicht')}</small>
              <strong>{t('Van data naar context')}</strong>
            </div>
            <span className="live-spark" />
          </div>
        </div>
      </div>
      <div id="program" />
      <SectionTitle
        title={t(date < today() ? 'Uitslagen & terugblik' : 'Op het programma')}
        aside={
          <div className="section-actions">
            <span className="subtle program-timezone">{t('Alle tijden in jouw tijdzone')}</span>
            <RefreshButton
              label="Programma bijwerken"
              loading={refreshing}
              onClick={() => setRetry((n) => n + 1)}
            />
          </div>
        }
      />
      {error && loadedDate.current === date && (
        <p role="alert">
          {t(error)} {t('De eerder geladen gegevens blijven zichtbaar.')}
        </p>
      )}
      <FixtureFilters
        date={date}
        league={league}
        team={team}
        leagues={hasChampions ? [...leagues, championsLeague] : leagues}
        fixtures={[...leagueFixtures, ...championsTeams]}
        disabled={!championsTeams.length && (loading || !!error)}
        onDateChange={changeDate}
        onLeagueChange={setLeague}
        onTeamChange={setTeam}
      />
      {hasUpcoming && !championsOnly && !championsTeam && (
        // One bar with a fixed footprint from the first render: only its text changes, so the
        // rows below never move when prices load, stay missing or recover.
        <p className={`program-odds-note${oddsError || missingPrices ? ' attention' : ''}`}>
          <span className="program-odds-status">
            {oddsError ? (
              <span role="status">{t('Odds tijdelijk niet beschikbaar.')}</span>
            ) : oddsLoading ? (
              t('Odds laden…')
            ) : missingPrices ? (
              t(
                tr(
                  missingPrices === 1
                    ? 'Nog geen odds voor {0} wedstrijd.'
                    : 'Nog geen odds voor {0} wedstrijden.',
                  [missingPrices],
                ),
              )
            ) : (
              t('1 · X · 2 met voorkeur voor Unibet; de bookmaker staat bij elke wedstrijd.')
            )}
          </span>
          <button
            className="text-button"
            disabled={oddsLoading}
            onClick={() => setOddsRetry((n) => n + 1)}
          >
            {t(oddsLoading ? 'Odds laden…' : 'Odds opnieuw laden')}
          </button>
        </p>
      )}
      {!loading && (!error || loadedDate.current === date) && (
        <DataNotice items={filtered.map((f) => f.availability)} />
      )}
      {isDemo && (
        <div className="demo-note">
          <Info size={15} />
          <span>
            {t(
              'Demo-omgeving · Alle wedstrijden en statistieken hieronder zijn fictieve voorbeelddata.',
            )}
          </span>
        </div>
      )}
      {championsOnly || championsTeam ? null : loading ? (
        <div
          className="program-skeleton fixture-group"
          role="status"
          aria-label={t('Programma laden…')}
        >
          <div className="league-heading">{t('Programma laden…')}</div>
          <div aria-hidden="true">
            {[0, 1, 2].map((row) => (
              <SkeletonFixtureRow key={row}>
                <OddsStripSkeleton />
              </SkeletonFixtureRow>
            ))}
          </div>
        </div>
      ) : error && loadedDate.current !== date ? (
        <ErrorBox message={error} retry={() => setRetry(retry + 1)} />
      ) : calendarOnly ? (
        champions ? null : (
          <p role="status">{t('Europese kalender laden…')}</p>
        )
      ) : filtered.length === 0 ? (
        <EmptyFixtures
          date={date}
          hasFilters={!!team || league !== 'all'}
          onDateChange={changeDate}
          onClearFilters={() => {
            setTeam('');
            setLeague('all');
          }}
        />
      ) : (
        <div className="fixture-group">
          <div className="league-heading">
            <span className="league-symbol">
              <Trophy size={18} />
            </span>
            <strong>
              {t(
                league === 'all'
                  ? hasChampions
                    ? 'Nationale competities'
                    : 'Alle competities'
                  : leagues.find((l) => l.id === league)?.name,
              )}
            </strong>
            <span className="fixture-count">
              {t(filtered.length)}
              {t(filtered.length === 1 ? ' wedstrijd' : ' wedstrijden')}
            </span>
          </div>
          {renderRows(upcomingRows)}
          {startedRows.length > 0 && upcomingRows.length > 0 && (
            <div className="started-heading">
              <span>{t('Gestart en afgelopen')}</span>
              <small>{t(startedRows.length)}</small>
            </div>
          )}
          {renderRows(startedRows)}
        </div>
      )}
      {showChampions && champions && (
        <ChampionsCalendar day={champions} date={date} team={team} now={now} retry={retry} />
      )}
      {!loading &&
        (!error || loadedDate.current === date) &&
        filtered.some((f) => isUpcoming(f, now)) && (
          <Spotlight date={date} league={league} navigate={navigate} />
        )}
      {!loading && (!error || loadedDate.current === date) && <DayRecap fixtures={filtered} />}
      {date >= today() && (
        <button className="combi-teaser" onClick={() => navigate('/combis')}>
          <span className="combi-teaser-icon" aria-hidden="true">
            <Layers3 size={18} />
          </span>
          <span>
            <strong>{t('Combivoorstellen')}</strong>
            <small>{t('Doelodd 2.00–3.00 · één bookmaker')}</small>
          </span>
          <ArrowRight size={18} aria-hidden="true" />
        </button>
      )}
      {!isDemo && date >= today() && (
        <button className="combi-teaser" onClick={() => navigate('/weekend')}>
          <span className="combi-teaser-icon" aria-hidden="true">
            <FlaskConical size={18} />
          </span>
          <span>
            <strong>{t('Weekendtest')}</strong>
            <small>{t('Jouw gevoel naast twee modellen')}</small>
          </span>
          <ArrowRight size={18} aria-hidden="true" />
        </button>
      )}
      {date >= today() && (
        <div className="dashboard-combi">
          <ComboFinder
            key={date}
            date={date}
            navigate={navigate}
            onSave={archive.add}
            onRemove={archive.remove}
            storageError={archive.error}
            savedCombos={archive.combos}
          />
        </div>
      )}
      {date >= today() && (
        <button className="text-button dashboard-combi" onClick={() => navigate('/combis')}>
          {t('Meer combivoorstellen en variatie →')}
        </button>
      )}
      <ComboHistory
        combos={archive.combos}
        error={archive.error}
        remove={archive.remove}
        navigate={navigate}
      />
      <div className="bottom-info">
        <div>
          <Database size={20} />
          <div>
            <strong>{t('Meerdere perspectieven. Eén analyse.')}</strong>
            <p>{t('Tot 20 recente duels, thuis- en uitvorm en historische ontmoetingen.')}</p>
          </div>
        </div>
        <span>
          <Check size={14} />
          {t(' Geen externe predictions')}
        </span>
      </div>
    </>
  );
}

/** The 1 · X · 2 strip of a program row while the first prices load. */
function OddsStripSkeleton() {
  return (
    <span className="fixture-odds is-loading">
      {['1', 'X', '2'].map((label) => (
        <span className="fixture-odd" key={label}>
          <small>{t(label)}</small>
          <strong>
            <Shimmer text="0.00" />
          </strong>
        </span>
      ))}
      <span className="fixture-odds-caption">
        <Shimmer text="Unibet België" />
      </span>
    </span>
  );
}
