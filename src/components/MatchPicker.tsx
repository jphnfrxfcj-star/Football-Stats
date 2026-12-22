import PageHeader from './PageHeader';
import { usePageActive } from './RetainedPage';
import { startScreenTiming, useResultTiming } from '../lib/screen-timing';
import RefreshButton from './RefreshButton';
import DataNotice from './DataNotice';
import FixtureFilters from './FixtureFilters';
import FixtureRow from './FixtureRow';
import EmptyFixtures from './EmptyFixtures';
import { t, tr, locale } from '../i18n';
import { Fragment, useEffect, useState } from 'react';
import type { OddsBoardReport } from '../analysis/odds-board';
import { modelV2Estimates, useModelChoice } from '../lib/model-choice';
import type { ModelV2Estimates } from '../../server/model-v2/estimates';
import { api, isDemo } from '../api';
import ChampionsCalendar, {
  championsFilterTeams,
  championsLeague,
  useChampionsDay,
} from './ChampionsCalendar';
import { today } from '../demo/data';
import { setSharedDate, sharedDate, useSharedDate } from '../lib/shared-date';
import type { Fixture } from '../domain/models';
import { isUpcoming } from '../analysis/recap';
import { SkeletonFixtureRow } from './ui';
export default function MatchPicker({ navigate }: { navigate: (path: string) => void }) {
  const pageActive = usePageActive();
  const [date, setDate] = useState(sharedDate),
    [league, setLeague] = useState(''),
    [team, setTeam] = useState(''),
    [retry, setRetry] = useState(0),
    [calendarRetry, setCalendarRetry] = useState(0);
  const [fixtures, setFixtures] = useState<Fixture[]>([]),
    [loading, setLoading] = useState(true),
    [error, setError] = useState('');
  // The European calendar can render before, or independently of, domestic fixtures.
  const champions = useChampionsDay(date, !isDemo && pageActive, calendarRetry);
  const hasChampions = !!champions?.matches.length && champions.status !== 'disabled';
  const championsOnly = league === championsLeague.id || team.startsWith('cl:');
  const showChampions = championsOnly || (!team && !league);
  const championsTeams =
    !league || league === championsLeague.id ? championsFilterTeams(champions) : [];
  useEffect(() => {
    if (!championsOnly || !champions) return;
    if (!hasChampions) setLeague('');
    if (
      team &&
      !champions.matches.some((m) => team === 'cl:' + m.homeId || team === 'cl:' + m.awayId)
    )
      setTeam('');
  }, [championsOnly, champions, hasChampions, team]);
  // Update pre-match prices at kickoff without fetching new fixtures.
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!pageActive || !showChampions || !hasChampions) return;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(timer);
  }, [pageActive, showChampions, hasChampions]);
  const model = useModelChoice();
  const [board, setBoard] = useState<OddsBoardReport | null>(null);
  const [boardState, setBoardState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [oddsRetry, setOddsRetry] = useState(0);
  const [estimates, setEstimates] = useState<ModelV2Estimates | null>(null);
  useEffect(() => {
    // Model probabilities and prices per upcoming match; the list works without them.
    setBoard(null);
    if (date < today()) return;
    setBoardState('loading');
    const c = new AbortController();
    api
      .oddsBoard(date, 1, c.signal, retry > 0 || oddsRetry > 0)
      .then((report) => {
        if (c.signal.aborted) return;
        setBoard(report);
        setBoardState('ready');
      })
      .catch(() => !c.signal.aborted && setBoardState('failed'));
    return () => c.abort();
  }, [date, retry, oddsRetry]);
  useEffect(() => {
    let active = true;
    setEstimates(null);
    if (model === 'v2' && date >= today())
      modelV2Estimates(date).then((value) => active && setEstimates(value));
    return () => {
      active = false;
    };
  }, [date, model]);
  useEffect(() => {
    const c = new AbortController();
    setLoading(true);
    setError('');
    api
      .fixtures(date, c.signal, retry > 0)
      .then((rows) => {
        if (!c.signal.aborted) setFixtures(rows);
      })
      .catch((e) => {
        if (!c.signal.aborted) setError(e.message);
      })
      .finally(() => {
        if (!c.signal.aborted) setLoading(false);
      });
    return () => c.abort();
  }, [date, retry]);
  const leagues = [...new Map(fixtures.map((f) => [f.league.id, f.league])).values()].sort((a, b) =>
    a.name.localeCompare(b.name, locale()),
  );
  if (hasChampions) leagues.push(championsLeague);
  const leagueFixtures = fixtures.filter((f) => !league || f.league.id === league);
  const order = new Map(leagues.map((l, i) => [l.id, i]));
  // Group by competition; the source order stays within a group.
  const filtered = leagueFixtures
    .filter((f) => !team || f.home.id === team || f.away.id === team)
    .map((f, i) => ({ f, i }))
    .sort((a, b) => (order.get(a.f.league.id) ?? 0) - (order.get(b.f.league.id) ?? 0) || a.i - b.i)
    .map(({ f }) => f);
  const insights = new Map(board?.matches.map((m) => [m.fixture.id, m.markets]) ?? []);
  // Matches still to play get the probability and price cells.
  const insightRow = (f: Fixture) => f.status === 'scheduled' && isUpcoming(f, Date.now());
  const missingOdds =
    boardState === 'ready'
      ? filtered.filter(
          (f) => insightRow(f) && !insights.get(f.id)?.some((m) => m.quotes.length > 0),
        ).length
      : 0;
  useResultTiming('picker', date, !loading && !error);
  useResultTiming(
    'picker-board',
    date,
    !loading && !error && filtered.some((f) => f.status === 'scheduled' && insights.has(f.id)),
  );
  const applyDate = (next: string) => {
    if (!next || next === date) return;
    setDate(next);
    setRetry(0);
    setCalendarRetry(0);
    setOddsRetry(0);
    setFixtures([]);
    setLoading(true);
    setLeague('');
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
    <section aria-label={t('Wedstrijd kiezen voor analyse')}>
      <PageHeader
        title="Matchanalyse"
        subtitle="Kies een wedstrijd om statistieken, odds en onderbouwing te bekijken."
        actions={
          <RefreshButton
            label="Programma bijwerken"
            loading={loading && !championsOnly}
            onClick={() => {
              if (!championsOnly) setRetry((n) => n + 1);
              if (showChampions) setCalendarRetry((n) => n + 1);
            }}
          />
        }
      />
      <FixtureFilters
        analysis
        date={date}
        league={league}
        team={team}
        leagues={leagues}
        fixtures={[...leagueFixtures, ...championsTeams]}
        disabled={!hasChampions && (loading || !!error)}
        onDateChange={changeDate}
        onLeagueChange={setLeague}
        onTeamChange={setTeam}
      />
      {!championsOnly && error && fixtures.length > 0 && (
        <p role="alert">
          {t(error)} {t('De eerder geladen gegevens blijven zichtbaar.')}
        </p>
      )}
      {filtered.some(insightRow) && (
        // Same fixed-footprint bar as on Wedstrijden: only its text changes.
        <p
          className={`program-odds-note picker-odds-note${boardState === 'failed' || missingOdds ? ' attention' : ''}`}
        >
          <span className="program-odds-status">
            {boardState === 'failed' ? (
              <span role="status">{t('Kansen en odds tijdelijk niet beschikbaar.')}</span>
            ) : boardState === 'loading' ? (
              t('Kansen en odds laden…')
            ) : missingOdds ? (
              t(
                tr(
                  missingOdds === 1
                    ? 'Nog geen odds voor {0} wedstrijd.'
                    : 'Nog geen odds voor {0} wedstrijden.',
                  [missingOdds],
                ),
              )
            ) : (
              t('Modelkans met de Unibet-prijs eronder.')
            )}
          </span>
          <button
            className="text-button"
            disabled={boardState === 'loading'}
            onClick={() => setOddsRetry((n) => n + 1)}
          >
            {t(boardState === 'loading' ? 'Odds laden…' : 'Odds opnieuw laden')}
          </button>
        </p>
      )}
      {!loading && !error && <DataNotice items={filtered.map((f) => f.availability)} />}
      {championsOnly ? null : loading && !fixtures.length ? (
        <div
          className="match-picker-list fixture-group"
          role="status"
          aria-label={t('Wedstrijden laden…')}
        >
          {[0, 1, 2, 3].map((row) => (
            <SkeletonFixtureRow key={row} className="match-picker-row">
              {date >= today() && <MatchInsights markets={[]} loading />}
            </SkeletonFixtureRow>
          ))}
        </div>
      ) : error && !fixtures.length ? (
        <p role="alert">
          {t(error)}{' '}
          <button className="text-button" onClick={() => setRetry((n) => n + 1)}>
            {t('Opnieuw proberen')}
          </button>
        </p>
      ) : (
        <div className={filtered.length ? 'match-picker-list fixture-group' : 'match-picker-list'}>
          {filtered.length ? (
            filtered.map((f, index) => {
              const markets = insights.get(f.id);
              return (
                <Fragment key={f.id}>
                  {!league &&
                    leagues.length > 1 &&
                    (index === 0 || filtered[index - 1].league.id !== f.league.id) && (
                      <div className="league-subheading">
                        <span>{t(f.league.name)}</span>
                        <small>
                          {t(filtered.filter((x) => x.league.id === f.league.id).length)}
                        </small>
                      </div>
                    )}
                  <FixtureRow fixture={f} navigate={navigate} className="match-picker-row">
                    {insightRow(f) && (
                      // The cells keep their place while the prices load or stay missing.
                      <MatchInsights
                        markets={markets ?? []}
                        loading={boardState === 'loading'}
                        v2={model === 'v2' ? estimates?.fixtures[f.id] : undefined}
                      />
                    )}
                  </FixtureRow>
                </Fragment>
              );
            })
          ) : showChampions && !isDemo && !champions ? (
            <p role="status">{t('Europese kalender laden…')}</p>
          ) : showChampions &&
            (hasChampions ||
              champions?.status === 'unavailable' ||
              champions?.status === 'stale') ? null : (
            <EmptyFixtures
              date={date}
              hasFilters={!!team || !!league}
              onDateChange={changeDate}
              onClearFilters={() => {
                setTeam('');
                setLeague('');
              }}
            />
          )}
        </div>
      )}
      {pageActive && showChampions && champions && (
        <ChampionsCalendar
          day={champions}
          date={date}
          team={team}
          now={now}
          retry={calendarRetry}
        />
      )}
    </section>
  );
}

const insightMarkets = [
  ['home', '1'],
  ['draw', 'X'],
  ['away', '2'],
  ['over25', 'Over 2.5'],
  ['btts', 'BTTS'],
] as const;
/** Model probability with the bookmaker price underneath, per key market. */
function MatchInsights({
  markets,
  loading = false,
  v2,
}: {
  markets: OddsBoardReport['matches'][number]['markets'];
  loading?: boolean;
  v2?: ModelV2Estimates['fixtures'][string];
}) {
  const result = (['home', 'draw', 'away'] as const).map(
    (key) => markets.find((m) => m.key === key)?.probability ?? null,
  );
  const favourite = result.every((value) => value === null)
    ? -1
    : result.indexOf(Math.max(...result.map((value) => value ?? -1)));
  return (
    <span
      className={`match-insights${loading ? ' is-loading' : ''}`}
      aria-label={t('Modelkansen en odds')}
      aria-busy={loading || undefined}
    >
      {insightMarkets.map(([key, label], index) => {
        const market = markets.find((m) => m.key === key);
        const estimate = key === 'over25' || key === 'btts' ? v2?.[key]?.probability : undefined;
        const probability = estimate != null ? estimate * 100 : (market?.probability ?? null);
        const quote =
          market?.quotes.find((q) => q.bookmaker === 'Unibet België') ?? market?.quotes[0];
        return (
          <span className={`match-insight${index === favourite ? ' lead' : ''}`} key={key}>
            <small>{t(label)}</small>
            {loading ? (
              <>
                <span className="insight-skeleton" aria-hidden="true">
                  {/* Hidden numbers give one block the exact height of both lines. */}
                  <strong>00%</strong>
                  <em>0.00</em>
                </span>
              </>
            ) : (
              <>
                <strong>{t(probability === null ? '—' : `${probability.toFixed(0)}%`)}</strong>
                <em>
                  {t(
                    quote
                      ? quote.decimal.toLocaleString(locale(), {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })
                      : '—',
                  )}
                </em>
              </>
            )}
          </span>
        );
      })}
    </span>
  );
}
