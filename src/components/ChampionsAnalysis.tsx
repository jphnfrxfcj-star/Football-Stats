import { useEffect, useState } from 'react';
import { championTeam } from '../domain/champions-teams';
import type { ChampionsMatch, ChampionsReport, HistoryMatch } from '../domain/champions';
import { locale, t, tr } from '../i18n';
import { cachedRead } from '../lib/read-cache';
import './ChampionsAnalysis.css';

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
function Form({ id, name, rows }: { id: string; name: string; rows: HistoryMatch[] }) {
  const results = rows.map((m) =>
    m.homeId === id ? m.score[0] - m.score[1] : m.score[1] - m.score[0],
  );
  return (
    <div>
      <h5>{championTeam(id, name).name}</h5>
      {rows.length ? (
        <>
          <div className="cl-form">
            {results.map((r, i) => (
              <span
                key={i}
                className={r > 0 ? 'won' : r < 0 ? 'lost' : 'drawn'}
                title={t(r > 0 ? 'Winst' : r < 0 ? 'Verlies' : 'Gelijk')}
              >
                {t(r > 0 ? 'W' : r < 0 ? 'V' : 'G')}
              </span>
            ))}
          </div>
          <div>
            {tr('Beide scoren · {0}/{1}', [
              rows.filter((m) => m.score.every((g) => g > 0)).length,
              rows.length,
            ])}
          </div>
          <div>
            {tr('Meer dan 2,5 goals · {0}/{1}', [
              rows.filter((m) => m.score[0] + m.score[1] > 2).length,
              rows.length,
            ])}
          </div>
          <details>
            <summary>{t('Bekijk duels')}</summary>
            <Results rows={rows} />
          </details>
        </>
      ) : (
        <div>{t('Geen eerdere duels gevonden.')}</div>
      )}
    </div>
  );
}
export default function ChampionsAnalysis({ match }: { match: ChampionsMatch }) {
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
    <div className="cl-analysis">
      <h4>{t('Champions League · laatste vijf duels')}</h4>
      <small>{t('Nieuwste eerst · na 90 minuten · vóór deze speeldag')}</small>
      <div className="cl-sides">
        <Form id={match.homeId} name={match.home} rows={report.home} />
        <Form id={match.awayId} name={match.away} rows={report.away} />
      </div>
      <h5>{t('Onderlinge duels')}</h5>
      {report.meetings.length ? (
        <Results rows={report.meetings} />
      ) : (
        <div>{t('Geen eerdere duels gevonden.')}</div>
      )}
      <small>
        {tr('Vanaf seizoen {0} · zonder voorrondes · OpenFootball en Football-Data.org', [
          report.since.slice(0, 4) + '/' + String(Number(report.since.slice(0, 4)) + 1).slice(-2),
        ])}
      </small>
    </div>
  );
}
