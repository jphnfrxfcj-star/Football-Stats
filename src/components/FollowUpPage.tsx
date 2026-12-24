import {
  Activity,
  CalendarClock,
  Brain,
  ChevronRight,
  FlaskConical,
  Layers3,
  NotebookPen,
  TrendingDown,
  Trophy,
} from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import type { ShadowReport } from '../../server/model-v2/report';
import { api, isDemo } from '../api';
import { betResult, type Bet } from '../domain/bets';
import type { DailyOdds } from '../domain/dailyOdds';
import type { FridayWeek, Judgements } from '../domain/fridayReport';
import type { Weekend } from '../domain/weekendReport';
import { locale, t, tr } from '../i18n';
import { readTrialCode } from '../lib/trial-code';
import PageHeader from './PageHeader';
import RefreshButton from './RefreshButton';
import { usePageActive } from './RetainedPage';
import { Shimmer } from './ui';
import { useComboHistory } from './useComboHistory';

type State = 'action' | 'warning' | 'running';
type Status = { state: State; text: string } | null;
const labels: Record<State, string> = {
  action: 'Actie nodig',
  warning: 'Let op',
  running: 'Loopt',
};
const failed: Status = { state: 'warning', text: 'Status kon niet worden geladen.' };

function Row({
  icon,
  title,
  about,
  status,
  onClick,
}: {
  icon: ReactNode;
  title: string;
  about: string;
  /** undefined: this row has no status; null: still loading. */
  status?: Status;
  /** Without it the row only informs. */
  onClick?: () => void;
}) {
  const Tag = onClick ? 'button' : 'div';
  return (
    <li>
      <Tag type={onClick && 'button'} className="follow-row" onClick={onClick}>
        <span className="follow-icon" aria-hidden="true">
          {icon}
        </span>
        <span className="follow-text">
          <strong>{t(title)}</strong>
          <small>{t(about)}</small>
          {status !== undefined && (
            <span className="follow-status">
              {status ? (
                <>
                  <span className={`follow-state ${status.state}`}>{t(labels[status.state])}</span>
                  {t(status.text)}
                </>
              ) : (
                <Shimmer text={'Volgende lijst vrijdag om 12 uur'} />
              )}
            </span>
          )}
        </span>
        {onClick && <ChevronRight size={18} aria-hidden="true" />}
      </Tag>
    </li>
  );
}

export function weekendStatus(weeks: FridayWeek[], mine: Judgements, now: number): Status {
  const week = weeks.at(-1);
  const open = (week?.goals ?? []).filter(
    (m) => m.judge && Date.parse(m.kickoff) > now && !mine[week!.friday]?.[m.id],
  ).length;
  if (open)
    return {
      state: 'action',
      text:
        open === 1
          ? t('Nog 1 wedstrijd te beoordelen')
          : tr('Nog {0} wedstrijden te beoordelen', [open]),
    };
  return { state: 'running', text: 'Volgende lijst vrijdag om 12 uur' };
}

export function dailyStatus({ days, last }: DailyOdds, now: number): Status {
  if (!last) return { state: 'running', text: 'De eerste odds worden morgenochtend bewaard.' };
  const text = tr('{0} bewaard · laatst {1}, {2} wedstrijden', [
    days === 1 ? t('1 dag') : tr('{0} dagen', [days]),
    new Date(last.recordedAt).toLocaleDateString(locale(), {
      day: 'numeric',
      month: 'short',
      timeZone: 'Europe/Brussels',
    }),
    last.matches,
  ]);
  // Unibet may refuse for a day; two days without a record needs a look.
  return { state: now - Date.parse(last.recordedAt) > 2 * 86400000 ? 'warning' : 'running', text };
}

export default function FollowUpPage({
  navigate,
  showModel,
}: {
  navigate: (path: string) => void;
  showModel: () => void;
}) {
  const active = usePageActive();
  const [retry, setRetry] = useState(0);
  const [weekend, setWeekend] = useState<Status>(null);
  const [combos, setCombos] = useState<Status>(null);
  const [model, setModel] = useState<Status>(null);
  const [daily, setDaily] = useState<Status>(null);
  const [bets, setBets] = useState<Status>(null);
  const saved = useComboHistory().combos.length;
  useEffect(() => {
    if (isDemo || !active) return;
    const controller = new AbortController();
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]);
    const read = async (url: string, headers?: HeadersInit) => {
      const response = await fetch(url, { signal, headers });
      if (!response.ok) throw Error();
      return response.json();
    };
    const show = (promise: Promise<Status>, set: (status: Status) => void) =>
      promise
        .catch(() => failed)
        .then((status) => {
          if (!controller.signal.aborted) set(status);
        });
    const code = readTrialCode();
    void show(
      Promise.all([
        read('/.netlify/functions/friday-report') as Promise<FridayWeek[]>,
        code
          ? (read('/proef/oordeel', { 'x-proef-code': code }) as Promise<Judgements>)
          : Promise.resolve({}),
      ]).then(([weeks, mine]) => weekendStatus(weeks, mine, Date.now())),
      setWeekend,
    );
    void show(
      (code
        ? (read('/proef/bets', { 'x-proef-code': code }) as Promise<Bet[]>)
        : Promise.resolve([])
      ).then((rows) => {
        const open = rows.filter((b) => betResult(b) === 'open').length;
        return {
          state: 'running',
          text: rows.length
            ? tr('{0} open · {1} afgerond', [open, rows.length - open])
            : 'Nog geen bets genoteerd.',
        };
      }),
      setBets,
    );
    void show(
      (read('/.netlify/functions/weekend-report') as Promise<Weekend[]>).then((rows) => {
        const missed = rows.filter((r) => r.missed).length;
        return {
          state: 'running',
          text: rows.length
            ? tr('{0} geregistreerd · {1} gemist', [rows.length - missed, missed])
            : 'Nog geen weekend geregistreerd.',
        };
      }),
      setCombos,
    );
    void show(
      (read('/.netlify/functions/daily-odds-report') as Promise<DailyOdds>).then((data) =>
        dailyStatus(data, Date.now()),
      ),
      setDaily,
    );
    void show(
      api.modelV2Report(signal).then((report: ShadowReport) =>
        report.stalled
          ? { state: 'warning', text: 'De registratie is stilgevallen' }
          : {
              state: 'running',
              text: tr('Laatste meting: {0}', [
                report.lastSuccessfulRun
                  ? new Date(report.lastSuccessfulRun).toLocaleString(locale(), {
                      day: 'numeric',
                      month: 'short',
                      hour: '2-digit',
                      minute: '2-digit',
                      timeZone: 'Europe/Brussels',
                    })
                  : '–',
              ]),
            },
      ),
      setModel,
    );
    return () => controller.abort();
  }, [active, retry]);

  return (
    <div className="follow-page">
      <PageHeader
        title="Opvolging"
        subtitle="Alle tests en metingen op één plek."
        actions={
          !isDemo && (
            <RefreshButton
              label="Opvolging bijwerken"
              loading={!weekend || !combos || !model || !daily || !bets}
              onClick={() => {
                setWeekend(null);
                setCombos(null);
                setModel(null);
                setDaily(null);
                setBets(null);
                setRetry((n) => n + 1);
              }}
            />
          )
        }
      />
      <ul className="panel follow-list">
        {!isDemo && (
          <>
            <Row
              icon={<NotebookPen size={18} />}
              title="Mijn bets"
              about="Jouw odds naast de slotprijs"
              status={bets}
              onClick={() => navigate('/bets')}
            />
            <Row
              icon={<FlaskConical size={18} />}
              title="Weekendtest"
              about="Jouw gevoel naast de modellen"
              status={weekend}
              onClick={() => navigate('/weekend')}
            />
            <Row
              icon={<TrendingDown size={18} />}
              title="Slotprijsmodel bèta"
              about="Raadpleeg het nieuwe model per wedstrijd"
              onClick={() => navigate('/slotprijs')}
            />
            <Row
              icon={<Trophy size={18} />}
              title="Combiproef"
              about="Virtuele weekendcombi’s W17 en W10"
              status={combos}
              onClick={() => navigate('/combiproef')}
            />
            <Row
              icon={<Activity size={18} />}
              title="Modelmeting"
              about="Model 2.0 naast het huidige model"
              status={model}
              onClick={() => navigate('/model-v2')}
            />
            <Row
              icon={<CalendarClock size={18} />}
              title="Dagelijkse odds"
              about="Unibet-odds van 18 competities, bewaard om het model later te trainen"
              status={daily}
            />
          </>
        )}
        <Row
          icon={<Layers3 size={18} />}
          title="Bewaarde combi’s"
          about={
            saved === 1 ? t('1 combi in deze browser') : tr('{0} combi’s in deze browser', [saved])
          }
          onClick={() => navigate('/combis')}
        />
        <Row
          icon={<Brain size={18} />}
          title="Ons model"
          about="Zo berekenen we de kansen"
          onClick={showModel}
        />
      </ul>
    </div>
  );
}
