import { startScreenTiming, useResultTiming } from '../lib/screen-timing';
import RefreshButton from './RefreshButton';
import DataNotice from './DataNotice';
import FixtureFilters from './FixtureFilters';
import FixtureRow from './FixtureRow';
import EmptyFixtures from './EmptyFixtures';
import { t, locale } from '../i18n';
import { Fragment, useEffect, useState } from 'react';
import type { OddsBoardReport } from '../analysis/odds-board';
import { modelV2Estimates, useModelChoice } from '../lib/model-choice';
import type { ModelV2Estimates } from '../../server/model-v2/estimates';
import { api } from '../api';
import { today } from '../demo/data';
import { setSharedDate, sharedDate, useSharedDate } from '../lib/shared-date';
import type { Fixture } from '../domain/models';
import { Loading } from './ui';
export default function MatchPicker({ navigate }: { navigate: (path: string) => void }) {
  const [date, setDate] = useState(sharedDate),
    [league, setLeague] = useState(''),
    [team, setTeam] = useState(''),
    [retry, setRetry] = useState(0);
  const [fixtures, setFixtures] = useState<Fixture[]>([]),
    [loading, setLoading] = useState(true),
    [error, setError] = useState('');
  const model = useModelChoice();
  const [board, setBoard] = useState<OddsBoardReport | null>(null);
  const [estimates, setEstimates] = useState<ModelV2Estimates | null>(null);
  useEffect(() => {
    // Model probabilities and prices per upcoming match; the list works without them.
    setBoard(null);
    if (date < today()) return;
    const c = new AbortController();
    api
      .oddsBoard(date, 1, c.signal, retry > 0)
      .then((report) => !c.signal.aborted && setBoard(report))
      .catch(() => undefined);
    return () => c.abort();
  }, [date, retry]);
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
  const leagueFixtures = fixtures.filter((f) => !league || f.league.id === league);
  const order = new Map(leagues.map((l, i) => [l.id, i]));
  // Group by competition; the source order stays within a group.
  const filtered = leagueFixtures
    .filter((f) => !team || f.home.id === team || f.away.id === team)
    .map((f, i) => ({ f, i }))
    .sort((a, b) => (order.get(a.f.league.id) ?? 0) - (order.get(b.f.league.id) ?? 0) || a.i - b.i)
    .map(({ f }) => f);
  const insights = new Map(board?.matches.map((m) => [m.fixture.id, m.markets]) ?? []);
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
  // A day chosen on Wedstrijden or Odds & kansen is followed here too.
  const shared = useSharedDate();
  useEffect(() => {
    applyDate(shared);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shared]);
  return (
    <section aria-label={t('Wedstrijd kiezen voor analyse')}>
      <div className="page-heading">
        <div>
          <h1>{t('Matchanalyse')}</h1>
          <p>{t('Kies een wedstrijd om statistieken, odds en onderbouwing te bekijken.')}</p>
        </div>
        <RefreshButton
          label="Programma bijwerken"
          loading={loading}
          onClick={() => setRetry((n) => n + 1)}
        />
      </div>
      <FixtureFilters
        analysis
        date={date}
        league={league}
        team={team}
        leagues={leagues}
        fixtures={leagueFixtures}
        disabled={loading || !!error}
        onDateChange={changeDate}
        onLeagueChange={setLeague}
        onTeamChange={setTeam}
      />
      {error && fixtures.length > 0 && (
        <p role="alert">
          {t(error)} {t('De eerder geladen gegevens blijven zichtbaar.')}
        </p>
      )}
      {!loading && !error && <DataNotice items={filtered.map((f) => f.availability)} />}
      {loading && !fixtures.length ? (
        <Loading />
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
                    {markets && f.status === 'scheduled' && (
                      <MatchInsights
                        markets={markets}
                        v2={model === 'v2' ? estimates?.fixtures[f.id] : undefined}
                      />
                    )}
                  </FixtureRow>
                </Fragment>
              );
            })
          ) : (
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
  v2,
}: {
  markets: OddsBoardReport['matches'][number]['markets'];
  v2?: ModelV2Estimates['fixtures'][string];
}) {
  const result = (['home', 'draw', 'away'] as const).map(
    (key) => markets.find((m) => m.key === key)?.probability ?? null,
  );
  const favourite = result.every((value) => value === null)
    ? -1
    : result.indexOf(Math.max(...result.map((value) => value ?? -1)));
  return (
    <span className="match-insights" aria-label={t('Modelkansen en odds')}>
      {insightMarkets.map(([key, label], index) => {
        const market = markets.find((m) => m.key === key);
        const estimate = key === 'over25' || key === 'btts' ? v2?.[key]?.probability : undefined;
        const probability = estimate != null ? estimate * 100 : (market?.probability ?? null);
        const quote =
          market?.quotes.find((q) => q.bookmaker === 'Unibet België') ?? market?.quotes[0];
        return (
          <span className={`match-insight${index === favourite ? ' lead' : ''}`} key={key}>
            <small>{t(label)}</small>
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
          </span>
        );
      })}
    </span>
  );
}
