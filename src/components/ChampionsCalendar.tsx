import { Fragment, useCallback, useEffect, useState } from 'react';
import { ChevronRight, Trophy } from 'lucide-react';
import type { ChampionsDay, ChampionsMatch, ChampionsPrices } from '../domain/champions';
import { locale, t, tr } from '../i18n';
import { cachedRead } from '../lib/read-cache';
import { usePageActive } from './RetainedPage';
import ChampionsAnalysis from './ChampionsAnalysis';
import { Badge, Shimmer, time } from './ui';
import { championTeam } from '../domain/champions-teams';
import './ChampionsCalendar.css';

export const championsLeague = {
  id: 'uefa.champions',
  name: 'Champions League',
  country: '',
  logo: null,
  refs: [],
};

export function championsFilterTeams(day: ChampionsDay | undefined) {
  return (
    day?.matches.map((m) => ({
      league: championsLeague,
      home: championTeam(m.homeId, m.home),
      away: championTeam(m.awayId, m.away),
    })) ?? []
  );
}

// A separate day read keeps European matches out of the analysis and odds caches.
export function useChampionsDay(date: string, enabled: boolean, retry: number) {
  const [result, setResult] = useState<{ date: string; day: ChampionsDay }>();
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    cachedRead<ChampionsDay>(
      `champions-league?date=${encodeURIComponent(date)}`,
      controller.signal,
      retry > 0,
      60_000,
    )
      .then((day) => {
        if (!controller.signal.aborted) setResult({ date, day });
      })
      .catch(() => {
        if (controller.signal.aborted) return;
        setResult((previous) => ({
          date,
          day:
            previous?.date === date && previous.day.observedAt
              ? { ...previous.day, status: 'stale' }
              : { status: 'unavailable', observedAt: null, matches: [] },
        }));
      });
    return () => controller.abort();
  }, [date, enabled, retry]);
  return result?.date === date ? result.day : undefined;
}

const phases: Record<string, string> = {
  'league-phase': 'Ligafase',
  'knockout-round-playoffs': 'Tussenronde',
  'round-of-16': 'Achtste finale',
  quarterfinals: 'Kwartfinale',
  semifinals: 'Halve finale',
  final: 'Finale',
};
function stage(match: ChampionsMatch) {
  return [
    t(phases[match.phase]),
    match.leg === 1 ? t('Heenwedstrijd') : match.leg === 2 ? t('Terugwedstrijd') : null,
  ]
    .filter(Boolean)
    .join(' · ');
}

type Prices = Record<string, ChampionsPrices>;
function useChampionsOdds(date: string, enabled: boolean, retry: number) {
  const [result, setResult] = useState<{ date: string; prices: Prices }>();
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    const publish = (prices: Prices) => {
      if (!controller.signal.aborted) setResult({ date, prices });
    };
    cachedRead<Prices>(
      'champions-odds?date=' + encodeURIComponent(date),
      controller.signal,
      retry > 0,
      60_000,
    )
      .then(publish)
      .catch(() => publish({}));
    return () => controller.abort();
  }, [date, enabled, retry]);
  return enabled && result?.date === date ? result.prices : undefined;
}

function upcoming(m: ChampionsMatch, now: number) {
  return m.status === 'scheduled' && !!m.kickoff && Date.parse(m.kickoff) > now;
}
function ChampionsRow({
  match,
  prices,
  now,
  showOdds,
  initialTab,
}: {
  match: ChampionsMatch;
  prices: Prices | undefined;
  now: number;
  showOdds: boolean;
  initialTab: 'overview' | 'odds';
}) {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const active = usePageActive();
  useEffect(() => {
    if (!active) setOpen(false);
  }, [active]);
  const score = match.extraTime ?? match.score;
  const price = prices?.[match.id];
  const age = Math.max(Date.now(), now) - Date.parse(price?.observedAt ?? '');
  const quote = age >= 0 && age < 6 * 3600000 ? price : undefined;
  const status =
    match.status === 'scheduled'
      ? match.kickoff && !upcoming(match, now)
        ? 'Uitslag volgt'
        : ''
      : { live: 'Bezig bij controle', finished: 'Einde', postponed: 'Uitg.', cancelled: 'Geann.' }[
          match.status
        ];
  return (
    <>
      <button
        type="button"
        className={`fixture-row champions-row status-${match.status}${showOdds ? ' has-odds' : ''}${score ? ' has-score' : ''}`}
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
      >
        <span className="fixture-time">
          <strong>{match.kickoff ? time(match.kickoff) : t('Tijd volgt')}</strong>
          {status && <em className="fixture-short">{t(status)}</em>}
        </span>
        {(['home', 'away'] as const).map((side, i) => {
          const team = championTeam(side === 'home' ? match.homeId : match.awayId, match[side]);
          const outcome =
            score && score[i] !== score[1 - i]
              ? score[i] > score[1 - i]
                ? ' winner'
                : ' loser'
              : '';
          return (
            <span key={side} className={'fixture-team ' + side + outcome}>
              <Badge team={team} />
              <span title={match[side]}>{team.name}</span>
              {score && <b className="team-score">{score[i]}</b>}
            </span>
          );
        })}
        {(match.extraTime || match.penalties) && (
          <span className="cl-outcome">
            {match.extraTime && t('Na verlenging')}
            {match.extraTime && match.penalties && ' · '}
            {match.penalties && tr('Strafschoppen {0}', [match.penalties.join('–')])}
          </span>
        )}
        {showOdds && (
          <span
            className={'fixture-odds' + (!prices ? ' is-loading' : !quote ? ' no-odds' : '')}
            aria-label={t('Wedstrijdodds')}
          >
            {(['home', 'draw', 'away'] as const).map((market, i) => (
              <span className="fixture-odd" key={market} title={t(['Thuis', 'Gelijk', 'Uit'][i])}>
                <small>{['1', 'X', '2'][i]}</small>
                <strong>
                  {!prices ? <Shimmer text="0.00" /> : (quote?.[market]?.toFixed(2) ?? '—')}
                </strong>
              </span>
            ))}
            <span
              className="fixture-odds-caption"
              title={quote ? new Date(quote.observedAt).toLocaleString(locale()) : undefined}
            >
              {!prices
                ? t('Odds laden…')
                : quote
                  ? 'Unibet · ' +
                    time(quote.observedAt) +
                    (age > 900000 ? t(' · momentopname') : '')
                  : t('Geen odds beschikbaar')}
            </span>
          </span>
        )}
        <span className="analyze-link">
          {t('Analyse')}
          <ChevronRight size={16} />
        </span>
      </button>
      {open && active && (
        <ChampionsAnalysis
          match={match}
          price={showOdds ? quote : undefined}
          initialTab={initialTab}
          onClose={close}
        />
      )}
    </>
  );
}

export default function ChampionsCalendar({
  day,
  date,
  team,
  now,
  retry,
  initialTab = 'overview',
}: {
  day: ChampionsDay;
  date: string;
  team: string;
  now: number;
  retry: number;
  initialTab?: 'overview' | 'odds';
}) {
  const active = usePageActive();
  const matches = day.matches.filter(
    (m) => !team || team === 'cl:' + m.homeId || team === 'cl:' + m.awayId,
  );
  const prices = useChampionsOdds(
    date,
    active && day.status === 'ready' && matches.some((m) => upcoming(m, now)),
    retry,
  );
  if (day.status === 'disabled' || (day.status === 'ready' && !matches.length)) return null;
  return (
    <section className="fixture-group champions-calendar" aria-label="Champions League">
      <div className="league-heading">
        <span className="league-symbol">
          <Trophy size={18} aria-hidden="true" />
        </span>
        <strong>Champions League</strong>
        {!!matches.length && (
          <span className="fixture-count">
            {matches.length}
            {t(matches.length === 1 ? ' wedstrijd' : ' wedstrijden')}
          </span>
        )}
      </div>
      {day.status === 'unavailable' ? (
        <p role="status">{t('De Europese kalender is tijdelijk niet beschikbaar.')}</p>
      ) : (
        <>
          {day.status === 'stale' && (
            <p role="status">{t('De Europese kalender is mogelijk verouderd.')}</p>
          )}
          {matches.map((match, index) => (
            <Fragment key={match.id}>
              {stage(match) && (index === 0 || stage(match) !== stage(matches[index - 1])) && (
                <div className="league-subheading">
                  <span>{stage(match)}</span>
                </div>
              )}
              <ChampionsRow
                match={match}
                initialTab={initialTab}
                prices={prices}
                now={now}
                showOdds={day.status === 'ready' && upcoming(match, now)}
              />
            </Fragment>
          ))}
          {day.observedAt && (
            <p className="cl-credit">
              {tr('Kalender gecontroleerd op {0}', [
                new Date(day.observedAt).toLocaleString(locale(), {
                  dateStyle: 'medium',
                  timeStyle: 'short',
                }),
              ])}
            </p>
          )}
          {!!matches.length && (
            <p className="cl-credit">
              <a href="https://www.football-data.org/" target="_blank" rel="noopener noreferrer">
                Football data provided by the Football-Data.org API
              </a>
            </p>
          )}
        </>
      )}
    </section>
  );
}
