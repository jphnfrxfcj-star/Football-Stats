import { useEffect, useState } from 'react';
import { t, tr, locale } from '../i18n';
import { weekendStats, type Weekend } from '../domain/weekendReport';
import { ErrorBox, Loading } from './ui';

const amount = (n: number) =>
  n.toLocaleString(locale(), {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
    signDisplay: 'exceptZero',
  });
const rate = (n: number) =>
  n.toLocaleString(locale(), { style: 'percent', maximumFractionDigits: 1 });

export default function WeekendPanel({ retry, refresh }: { retry: number; refresh: () => void }) {
  const [rows, setRows] = useState<Weekend[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [limit, setLimit] = useState<1 | 2>(1);
  useEffect(() => {
    const controller = new AbortController();
    setFailed(false);
    fetch('/.netlify/functions/weekend-report', {
      signal: AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]),
    })
      .then(async (response) => {
        if (!response.ok) throw Error();
        const data = await response.json();
        if (!Array.isArray(data)) throw Error();
        if (!controller.signal.aborted) setRows(data);
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, [retry]);
  const missed = rows?.filter((r) => r.missed).length ?? 0;
  const show = (row: Weekend, strategy: 'W17' | 'W10') => {
    const tickets = row[strategy].slice(0, limit);
    if (!tickets.length) return t('Geen combi');
    if (tickets.includes(null)) return t('Openstaand');
    return amount(tickets.reduce<number>((sum, n) => sum + n!, 0));
  };
  return (
    <section className="panel weekend-panel">
      <h2>{t('Weekendproef')}</h2>
      <p>
        {t(
          'Vrijdag om 12 uur leggen we de combi’s vast. Dinsdag om 12 uur controleren we de uitslagen. Beide tijdstippen zijn Belgische tijd.',
        )}
      </p>
      {failed ? (
        <ErrorBox message={t('De weekendproef kon niet worden geladen.')} retry={refresh} />
      ) : !rows ? (
        <Loading />
      ) : !rows.length ? (
        <strong>{t('Nog geen weekend geregistreerd.')}</strong>
      ) : (
        <>
          <strong>{tr('{0} geregistreerd · {1} gemist', [rows.length - missed, missed])}</strong>
          <p>
            {t(
              'De eerste 52 geregistreerde weekenden geven een tussenstand. Winst is daarmee niet bewezen.',
            )}
          </p>
          <div className="weekend-options">
            {([1, 2] as const).map((n) => (
              <button type="button" key={n} aria-pressed={limit === n} onClick={() => setLimit(n)}>
                {n === 1 ? t('Eerste combi') : t('Alle combi’s')}
              </button>
            ))}
          </div>
          <div className="mv2-markets">
            {(['W17', 'W10'] as const).map((strategy) => {
              const s = weekendStats(rows, strategy, limit);
              return (
                <div key={strategy}>
                  <h3>{strategy}</h3>
                  <p>
                    {strategy === 'W17'
                      ? t('Over 1,5 in twee verschillende competities')
                      : t('Ook Over 2,5 en beide ploegen scoren')}
                  </p>
                  <dl>
                    <dt>{t('Netto in eenheden')}</dt>
                    <dd>{s.bets ? amount(s.net) : '–'}</dd>
                    <dt>{t('Rendement')}</dt>
                    <dd>{s.bets ? rate(s.net / s.bets) : '–'}</dd>
                    <dt>{t('Gewonnen combi’s')}</dt>
                    <dd>
                      {s.bets ? s.wins + ' / ' + s.bets + ' · ' + rate(s.wins / s.bets) : '–'}
                    </dd>
                    <dt>{t('Maximale terugval')}</dt>
                    <dd>{s.bets ? amount(-s.drawdown) : '–'}</dd>
                    <dt>{t('Afgeronde weekenden')}</dt>
                    <dd>{s.played}</dd>
                    <dt>{t('Openstaande weekenden')}</dt>
                    <dd>{s.pending}</dd>
                    <dt>{t('Weekenden zonder combi')}</dt>
                    <dd>{s.skipped}</dd>
                  </dl>
                </div>
              );
            })}
          </div>
          <p>
            {t(
              'Per combi telt één virtuele eenheid. Alleen volledig beoordeelde weekenden binnen je selectie tellen mee. De terugval meet het grootste verlies vanaf een eerdere piek per weekend.',
            )}
          </p>
          <details>
            <summary>{t('Netto per weekend')}</summary>
            <table>
              <thead>
                <tr>
                  <th>{t('Vrijdag')}</th>
                  <th>W17</th>
                  <th>W10</th>
                </tr>
              </thead>
              <tbody>
                {[...rows].reverse().map((row) => (
                  <tr key={row.friday}>
                    <td>
                      {new Date(row.friday).toLocaleDateString(locale(), { timeZone: 'UTC' })}
                    </td>
                    {row.missed ? (
                      <td colSpan={2}>{t('Registratie gemist')}</td>
                    ) : (
                      <>
                        <td>{show(row, 'W17')}</td>
                        <td>{show(row, 'W10')}</td>
                      </>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </details>
        </>
      )}
    </section>
  );
}
