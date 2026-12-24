import { priceOr } from '../lib/format';
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Trophy, X } from 'lucide-react';
import { championTeam } from '../domain/champions-teams';
import type {
  ChampionsMatch,
  ChampionsPrices,
  ChampionsReport,
  HistoryMatch,
} from '../domain/champions';
import { locale, t, tr } from '../i18n';
import { cachedRead } from '../lib/read-cache';
import { useScrollLock } from '../lib/use-scroll-lock';
import { Badge, time, dateLabel } from './ui';
import './ChampionsAnalysis.css';

const tabs = ['Overzicht', 'Statistieken', 'Onderling', 'Odds'];

function Results({ rows }: { rows: HistoryMatch[] }) {
  return (
    <ul>
      {rows.map((m) => (
        <li key={m.date + m.home + m.away}>
          <time dateTime={m.date}>
            {new Date(m.date).toLocaleDateString(locale(), {
              day: '2-digit',
              month: '2-digit',
              year: '2-digit',
              timeZone: 'UTC',
            })}
          </time>
          <span>{championTeam(m.homeId, m.home).name}</span>
          <b>{m.score.join(' – ')}</b>
          <span>{championTeam(m.awayId, m.away).name}</span>
        </li>
      ))}
    </ul>
  );
}

export function recentStats(
  id: string,
  rows: HistoryMatch[],
  venue: 'all' | 'home' | 'away' = 'all',
) {
  const games = rows
    .filter((m) => venue === 'all' || (venue === 'home' ? m.homeId : m.awayId) === id)
    .map((m) => (m.homeId === id ? m.score : [m.score[1], m.score[0]]));
  const scored = games.reduce((sum, [g]) => sum + g, 0);
  const against = games.reduce((sum, [, g]) => sum + g, 0);
  return {
    count: games.length,
    scored,
    against,
    average: games.length ? scored / games.length : null,
    clean: games.filter(([, a]) => a === 0).length,
    both: games.filter(([g, a]) => g > 0 && a > 0).length,
    over: games.filter(([g, a]) => g + a > 2).length,
    form: games.map(([g, a]) => (g > a ? 'W' : g === a ? 'G' : 'V')),
  };
}
type Stats = ReturnType<typeof recentStats>;
function Form({ stats }: { stats: Stats }) {
  return (
    <span className="cl-form">
      {stats.form.map((r, i) => (
        <span
          key={i}
          data-result={r}
          title={t(r === 'W' ? 'Winst' : r === 'V' ? 'Verlies' : 'Gelijk')}
        >
          {t(r)}
        </span>
      ))}
    </span>
  );
}

function Comparison({
  match,
  report,
  statsTab,
}: {
  match: ChampionsMatch;
  report: ChampionsReport;
  statsTab: boolean;
}) {
  const [venue, setVenue] = useState<'all' | 'home' | 'away'>('all');
  const sides = (['home', 'away'] as const).map((side) => {
    const id = side === 'home' ? match.homeId : match.awayId;
    return {
      name: championTeam(id, match[side]).name,
      rows: report[side],
      stats: recentStats(id, report[side], statsTab ? venue : 'all'),
    };
  });
  const metric = (label: string, read: (stats: Stats) => React.ReactNode) => (
    <tr>
      <th scope="row">{t(label)}</th>
      {sides.map(({ stats }, i) => (
        <td key={i}>{stats.count ? read(stats) : '—'}</td>
      ))}
    </tr>
  );
  const average = (value: number) =>
    value.toLocaleString(locale(), { minimumFractionDigits: 1, maximumFractionDigits: 2 });
  return (
    <>
      <h3>{t('Champions League · laatste vijf duels')}</h3>
      <small>{t('Nieuwste eerst · na 90 minuten · vóór deze speeldag')}</small>
      {statsTab && (
        <div className="cl-venue" role="group" aria-label={t('Speellocatie')}>
          {(['all', 'home', 'away'] as const).map((v, i) => (
            <button key={v} type="button" aria-pressed={venue === v} onClick={() => setVenue(v)}>
              {t(['Alle', 'Thuis', 'Uit'][i])}
            </button>
          ))}
        </div>
      )}
      <table>
        <thead>
          <tr>
            <th scope="col">{t('Per ploeg')}</th>
            {sides.map(({ name }) => (
              <th key={name} scope="col">
                {name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {statsTab ? (
            <>
              {metric('Duels', (s) => s.count)}
              {metric('Gescoord', (s) => s.scored)}
              {metric('Tegen', (s) => s.against)}
              {metric('Goals voor per duel', (s) => average(s.average!))}
              {metric('Goals tegen per duel', (s) => average(s.against / s.count))}
              {metric('Nul gehouden', (s) => s.clean + '/' + s.count)}
            </>
          ) : (
            <>
              {metric('Vorm', (s) => (
                <Form stats={s} />
              ))}
              {metric('Goals voor per duel', (s) => average(s.average!))}
              {metric('Beide scoren', (s) => s.both + '/' + s.count)}
              {metric('Meer dan 2,5 goals', (s) => s.over + '/' + s.count)}
            </>
          )}
        </tbody>
      </table>
      {sides.some((s) => !s.stats.count) && (
        <small>{t('— Geen eerdere duels gevonden voor deze selectie.')}</small>
      )}
      {!statsTab &&
        sides.map(
          ({ name, rows }) =>
            rows.length > 0 && (
              <details key={name}>
                <summary>{tr('Bekijk duels · {0}', [name])}</summary>
                <Results rows={rows} />
              </details>
            ),
        )}
    </>
  );
}
function History({ match, tab }: { match: ChampionsMatch; tab: number }) {
  const [report, setReport] = useState<ChampionsReport | null>();
  const [attempt, retry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setReport(undefined);
    cachedRead<ChampionsReport>('champions-analysis/' + match.id, controller.signal, attempt > 0)
      .then((r) => {
        if (!controller.signal.aborted) setReport(r);
      })
      .catch(() => {
        if (!controller.signal.aborted) setReport(null);
      });
    return () => controller.abort();
  }, [match.id, attempt]);
  if (report === undefined) return <p role="status">{t('Wedstrijdhistoriek laden…')}</p>;
  if (!report)
    return (
      <p role="status">
        {t('Historiek tijdelijk niet beschikbaar.')}{' '}
        <button type="button" onClick={() => retry(attempt + 1)}>
          {t('Opnieuw proberen')}
        </button>
      </p>
    );
  return (
    <>
      {tab === 2 ? (
        <>
          <h3>{t('Onderlinge duels')}</h3>
          {report.meetings.length ? (
            <>
              <small>{t('Nieuwste eerst · na 90 minuten · vóór deze speeldag')}</small>
              <Results rows={report.meetings} />
            </>
          ) : (
            <p>{t('Geen onderlinge duels beschikbaar.')}</p>
          )}
        </>
      ) : (
        <Comparison match={match} report={report} statsTab={tab === 1} />
      )}
      <small className="cl-source">
        {tr('Vanaf seizoen {0} · zonder voorrondes · OpenFootball en Football-Data.org', [
          report.since.slice(0, 4) + '/' + String(Number(report.since.slice(0, 4)) + 1).slice(-2),
        ])}
      </small>
    </>
  );
}

type Props = {
  match: ChampionsMatch;
  price?: ChampionsPrices;
  onClose: () => void;
  initialTab?: 'overview' | 'odds';
};
export default function ChampionsAnalysis({ match, price, onClose, initialTab }: Props) {
  const [tab, setTab] = useState(initialTab === 'odds' ? 3 : 0);
  const [now, setNow] = useState(Date.now);
  const dialog = useRef<HTMLDialogElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const id = useId();
  const home = championTeam(match.homeId, match.home);
  const away = championTeam(match.awayId, match.away);
  const score = match.extraTime ?? match.score;
  const age = now - Date.parse(price?.observedAt ?? '');
  const quote =
    match.status === 'scheduled' &&
    match.kickoff &&
    Date.parse(match.kickoff) > now &&
    age >= 0 &&
    age < 21600000
      ? price
      : null;
  const stamp = quote
    ? new Date(quote.observedAt).toLocaleString(locale(), {
        day: 'numeric',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      })
    : '';
  const status =
    match.status === 'scheduled'
      ? match.kickoff
        ? Date.parse(match.kickoff) > now
          ? time(match.kickoff)
          : t('Uitslag volgt')
        : t('Tijd volgt')
      : t(
          {
            live: 'Bezig bij controle',
            finished: 'Uitslag onbekend',
            postponed: 'Uitgesteld',
            cancelled: 'Geannuleerd',
          }[match.status],
        );
  useScrollLock(true, dialog);
  useLayoutEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);
  useEffect(() => {
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 10000);
    return () => clearInterval(timer);
  }, [price]);
  useLayoutEffect(() => {
    panel.current?.scrollTo(0, 0);
  }, [tab]);
  const market = quote && [quote.home, quote.draw, quote.away];
  return createPortal(
    <dialog
      className="cl-analysis"
      ref={dialog}
      aria-label={'Champions League · ' + home.name + ' – ' + away.name}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        e.stopPropagation();
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="cl-sheet">
        <div className="cl-head">
          <div className="cl-title">
            <Trophy size={16} />
            Champions League
            <button type="button" aria-label={t('Sluiten')} onClick={onClose}>
              <X size={20} />
            </button>
          </div>
          <div className="cl-duel">
            <div>
              <Badge team={home} size="large" />
              {home.name}
            </div>
            <div>
              <small>{dateLabel(match.date, true)}</small>
              <b>{score ? score.join(' – ') : status}</b>
              {match.extraTime && <small>{t('Na verlenging')}</small>}
              {match.penalties && (
                <small>{tr('Strafschoppen {0}', [match.penalties.join('–')])}</small>
              )}
            </div>
            <div>
              <Badge team={away} size="large" />
              {away.name}
            </div>
          </div>
          {market && (
            <div className="cl-price" aria-label={t('Wedstrijdodds')}>
              {market.map((value, i) => (
                <span key={i}>
                  {['1', 'X', '2'][i]} <strong>{priceOr(value)}</strong>
                </span>
              ))}
            </div>
          )}
          {market && (
            <small>
              Unibet · {stamp}
              {age > 900000 && t(' · momentopname')}
            </small>
          )}
        </div>
        <div
          role="tablist"
          aria-label={t('Analyse')}
          onKeyDown={(e) => {
            const index = (
              { ArrowLeft: (tab + 3) % 4, ArrowRight: (tab + 1) % 4, Home: 0, End: 3 } as Record<
                string,
                number
              >
            )[e.key];
            if (typeof index !== 'number') return;
            e.preventDefault();
            setTab(index);
            document.getElementById(id + index)?.focus();
          }}
        >
          {tabs.map((label, i) => (
            <button
              type="button"
              role="tab"
              id={id + i}
              key={label}
              aria-controls={id + 'panel'}
              tabIndex={i === tab ? 0 : -1}
              aria-selected={tab === i}
              onClick={() => setTab(i)}
            >
              {t(label)}
            </button>
          ))}
        </div>
        <div ref={panel} tabIndex={0} role="tabpanel" id={id + 'panel'} aria-labelledby={id + tab}>
          {tab === 3 ? (
            <>
              <h3>{t('Wedstrijdresultaat · 90 minuten')}</h3>
              {market ? (
                <>
                  <small>
                    Unibet · {stamp}
                    {age > 900000 && t(' · momentopname')}
                  </small>
                  <ul className="cl-markets">
                    {market.map((value, i) => (
                      <li key={i}>
                        <b>{['1', 'X', '2'][i]}</b>
                        <span>{[home.name, t('Gelijk'), away.name][i]}</span>
                        <strong>{priceOr(value)}</strong>
                      </li>
                    ))}
                  </ul>
                  <small>{t('Controleer de actuele prijs bij Unibet.')}</small>
                </>
              ) : (
                <p>{t('Geen odds beschikbaar')}</p>
              )}
            </>
          ) : (
            <History key={match.id} match={match} tab={tab} />
          )}
        </div>
      </div>
    </dialog>,
    document.body,
  );
}
