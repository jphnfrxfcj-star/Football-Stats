import WeekendPanel from './WeekendPanel';
import { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Download } from 'lucide-react';
import { api, isDemo } from '../api';
import type { ShadowReport } from '../../server/model-v2/report';
import { t, tr, locale } from '../i18n';
import RefreshButton from './RefreshButton';
import { ErrorBox, Loading } from './ui';
import './ModelV2Page.css';

const competitionNames: Record<string, string> = {
  E0: 'Premier League',
  SP1: 'La Liga',
  I1: 'Serie A',
  F1: 'Ligue 1',
  D1: 'Bundesliga',
};
const marketNames: Record<string, string> = {
  btts: 'Beide ploegen scoren',
  over25: 'Meer dan 2,5 goals',
};
const modelNames = {
  league: 'Competitiegemiddelde',
  existing: 'Huidig model',
  m1: 'Model 2.0',
} as const;

const number = (value: number | null, digits = 4) =>
  value === null
    ? '–'
    : value.toLocaleString(locale(), {
        minimumFractionDigits: digits,
        maximumFractionDigits: digits,
      });
const percent = (value: number | null) =>
  value === null
    ? '–'
    : value.toLocaleString(locale(), { style: 'percent', maximumFractionDigits: 1 });
const moment = (value: string | null) =>
  value
    ? new Date(value).toLocaleString(locale(), {
        dateStyle: 'medium',
        timeStyle: 'short',
        timeZone: 'Europe/Brussels',
      })
    : '–';

function Over15Trial({ data }: { data: NonNullable<ShadowReport['m3']> }) {
  return (
    <section className="panel mv2-over15">
      <div className="panel-title">
        <h2>{t('M3 · Over 1,5 goals')}</h2>
        <span>{tr('{0} afgehandelde duels', [String(data.settled)])}</span>
      </div>
      <p className="mv2-empty">
        {t(
          'Voor de aftrap bewaren we twee kansen. De combinatie voegt het competitiegemiddelde en de teamsterkte toe aan de huidige gewogen kans. De livekansen blijven gelijk.',
        )}
      </p>
      {data.settled > 0 ? (
        <>
          <div
            className="table-scroll"
            tabIndex={0}
            role="region"
            aria-label={t('M3 · Over 1,5 goals')}
          >
            <table>
              <thead>
                <tr>
                  <th scope="col">{t('Methode')}</th>
                  <th scope="col">{t('Gemiddelde kans')}</th>
                  <th scope="col">{t('Brier-score')}</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <th scope="row">{t('Gewogen')}</th>
                  <td>{percent(data.weighted)}</td>
                  <td>{number(data.weightedBrier, 5)}</td>
                </tr>
                <tr className="mv2-candidate">
                  <th scope="row">{t('Combinatie')}</th>
                  <td>{percent(data.blend)}</td>
                  <td>{number(data.blendBrier, 5)}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p className="mv2-verdict">
            {tr('In {0} van deze duels vielen minstens twee goals.', [percent(data.observed)])}{' '}
            {t('Een lagere Brier-score is beter. Bij weinig duels is het verschil onzeker.')}
          </p>
        </>
      ) : (
        <p className="mv2-empty">
          {t(
            'De vergelijking verschijnt zodra er uitslagen zijn voor duels met beide voorspellingen.',
          )}
        </p>
      )}
      <p className="mv2-empty">
        {tr(
          'Geregistreerd {0} · Wacht op uitslag {1} · Geen voorspelling {2} · Uitgesloten {3}',
          [data.registered, data.pending, data.abstained, data.excluded].map(String),
        )}
      </p>
      {data.byDivision.length > 0 && (
        <details>
          <summary>{t('M3 per competitie')}</summary>
          <div
            className="table-scroll"
            tabIndex={0}
            role="region"
            aria-label={t('M3 per competitie')}
          >
            <table>
              <thead>
                <tr>
                  <th scope="col">{t('Competitie')}</th>
                  <th scope="col">{t('Uitslag bekend')}</th>
                  <th scope="col">{t('Over 1,5')}</th>
                  <th scope="col">{t('Brier gewogen')}</th>
                  <th scope="col">{t('Brier combinatie')}</th>
                </tr>
              </thead>
              <tbody>
                {data.byDivision.map((row) => (
                  <tr key={row.division}>
                    <th scope="row">{competitionNames[row.division] ?? row.division}</th>
                    <td>{row.settled}</td>
                    <td>{percent(row.observed)}</td>
                    <td>{number(row.weightedBrier, 5)}</td>
                    <td>{number(row.blendBrier, 5)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      )}
    </section>
  );
}

export default function ModelV2Page() {
  const [report, setReport] = useState<ShadowReport | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(!isDemo);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    if (isDemo) return;
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    api
      .modelV2Report(controller.signal)
      .then(setReport)
      .catch((e: Error) => {
        if (!controller.signal.aborted) setError(e.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [retry]);

  return (
    <div className="model-v2-page">
      <div className="page-heading odds-page-heading">
        <div>
          <div className="eyebrow">
            {report?.phase === 'formal' || report?.phase === 'closed'
              ? t('FORMELE METING')
              : t('PARALLELLE PROEF')}
          </div>
          <h1>{t('Model 2.0 volgen')}</h1>
          <p>
            {t(
              'Model 2.0 rekent stil mee naast het huidige model. Het verandert geen live voorstellen, odds of combi’s.',
            )}
          </p>
        </div>
        {!isDemo && (
          <RefreshButton
            label="Model 2.0-overzicht bijwerken"
            loading={loading}
            onClick={() => setRetry((n) => n + 1)}
          />
        )}
      </div>
      {!isDemo && <WeekendPanel retry={retry} refresh={() => setRetry((n) => n + 1)} />}
      {isDemo ? (
        <div className="empty-state">
          <h3>{t('Alleen beschikbaar met echte gegevens')}</h3>
          <p>{t('De demo-omgeving registreert geen voorspellingen.')}</p>
        </div>
      ) : error ? (
        <ErrorBox message={error} retry={() => setRetry((n) => n + 1)} />
      ) : !report ? (
        <Loading />
      ) : (
        <>
          <p className="spotlight-note">
            {report.phase === 'formal'
              ? t(
                  'De formele meting loopt. De scores en de formele export blijven afgeschermd tot 8 juli 2034 om 00.00 UTC.',
                )
              : report.phase === 'closed'
                ? t(
                    'De formele meting is afgesloten. De resultaten vereisen nog een onafhankelijke controle.',
                  )
                : t(
                    'De cijfers komen uit de technische proef. De formele meting start op 1 juli 2027.',
                  )}
          </p>
          <section
            className={report.stalled ? 'mv2-status mv2-status-warning' : 'mv2-status'}
            role={report.stalled ? 'alert' : 'status'}
          >
            {report.stalled ? (
              <AlertTriangle size={18} aria-hidden="true" />
            ) : (
              <CheckCircle2 size={18} aria-hidden="true" />
            )}
            <div>
              <strong>
                {t(
                  report.stalled
                    ? 'De registratie is stilgevallen'
                    : 'De registratie draait elke 15 minuten',
                )}
              </strong>
              <span>{tr('Laatste geslaagde run: {0}', [moment(report.lastSuccessfulRun)])}</span>
              {report.lastErrors.length > 0 && (
                <span className="mv2-errors">
                  {report.lastErrors
                    .map((e) => {
                      const [, prefix, text] = /^([A-Z0-9]+: )?(.*)$/s.exec(e) ?? [];
                      return `${prefix ?? ''}${t(text ?? e)}`;
                    })
                    .join(' · ')}
                </span>
              )}
            </div>
          </section>

          {!report.scoresHidden && report.phase === 'trial' && (
            <div className="mv2-markets">
              {report.markets.map((market) => (
                <section className="panel" key={market.market}>
                  <div className="panel-title">
                    <h2>{t(marketNames[market.market])}</h2>
                    <span>
                      {market.settled
                        ? tr('{0} afgehandelde duels · {1} raak', [
                            String(market.settled),
                            percent(market.hitRate),
                          ])
                        : tr('{0} afgehandelde duels', ['0'])}
                    </span>
                  </div>
                  {market.settled === 0 ? (
                    <p className="mv2-empty">
                      {t('Nog geen afgehandelde duels met drie geregistreerde kansen.')}
                    </p>
                  ) : (
                    <>
                      <div
                        className="table-scroll"
                        tabIndex={0}
                        role="region"
                        aria-label={t(marketNames[market.market])}
                      >
                        <table>
                          <thead>
                            <tr>
                              <th scope="col">{t('Methode')}</th>
                              <th scope="col">{t('Brier-score')}</th>
                              <th scope="col">{t('Log loss')}</th>
                            </tr>
                          </thead>
                          <tbody>
                            {(Object.keys(modelNames) as (keyof typeof modelNames)[]).map((key) => (
                              <tr key={key} className={key === 'm1' ? 'mv2-candidate' : undefined}>
                                <th scope="row">{t(modelNames[key])}</th>
                                <td>{number(market.models[key].brier)}</td>
                                <td>{number(market.models[key].logLoss)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                      <p className="mv2-verdict">
                        {tr('Model 2.0 tegenover het huidige model: {0} Brier', [
                          number(market.m1VsExisting),
                        ])}
                        <br />
                        <small>
                          {t(
                            'Lager is beter. Een negatief verschil is gunstig voor Model 2.0. Bij weinig duels zegt dit nog niets.',
                          )}
                        </small>
                      </p>
                    </>
                  )}
                </section>
              ))}
            </div>
          )}

          {!report.scoresHidden && report.m3 && <Over15Trial data={report.m3} />}

          <section className="panel">
            <div className="panel-title">
              <h2>{t('Dekking per competitie')}</h2>
              <span>
                {report.phase === 'trial'
                  ? tr('Gespeelde duels sinds de start van de proef ({0})', [
                      moment(report.trialStart),
                    ])
                  : t('Formele meetperiode vanaf 1 juli 2027')}
              </span>
            </div>
            {report.coverage.length === 0 ? (
              <p className="mv2-empty">{t('Nog geen duels geregistreerd.')}</p>
            ) : (
              <div
                className="table-scroll"
                tabIndex={0}
                role="region"
                aria-label={t('Dekking per competitie')}
              >
                <table>
                  <thead>
                    <tr>
                      <th scope="col">{t('Competitie')}</th>
                      <th scope="col">{t('Gespeeld')}</th>
                      <th scope="col">{t('Tijdig geregistreerd')}</th>
                      <th scope="col">{t('Gemist')}</th>
                      <th scope="col">{t('Uitslag bekend')}</th>
                      <th scope="col">{t('Onthouden')}</th>
                      <th scope="col">{t('Uitgesloten')}</th>
                      <th scope="col">{t('Komend, al geregistreerd')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.coverage.map((row) => (
                      <tr key={row.division}>
                        <th scope="row">{competitionNames[row.division] ?? row.division}</th>
                        <td>{row.planned}</td>
                        <td>{row.onTime}</td>
                        <td>
                          {row.missed}
                          {row.lateInRegister > 0 &&
                            ` (${tr('{0} te laat bekend', [String(row.lateInRegister)])})`}
                        </td>
                        <td>{row.settled}</td>
                        <td>{row.abstained}</td>
                        <td>{row.excluded}</td>
                        <td>{row.upcomingRegistered}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {report.coverage.length > 0 && (
            <section className="panel">
              <div className="panel-title">
                <h2>{t('Datakwaliteit per competitie')}</h2>
                <span>{t('Prijsleeftijd op het moment van registratie')}</span>
              </div>
              <div
                className="table-scroll"
                tabIndex={0}
                role="region"
                aria-label={t('Datakwaliteit per competitie')}
              >
                <table>
                  <thead>
                    <tr>
                      <th scope="col">{t('Competitie')}</th>
                      <th scope="col">{t('Aftrap onbekend')}</th>
                      <th scope="col">{t('Kernvariant gebruikt')}</th>
                      <th scope="col">{t('Prijs ontbreekt')}</th>
                      <th scope="col">{t('Oudste prijs (min)')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.coverage.map((row) => (
                      <tr key={row.division}>
                        <th scope="row">{competitionNames[row.division] ?? row.division}</th>
                        <td>{row.unknownKickoffs}</td>
                        <td>{row.coreFallbacks}</td>
                        <td>{row.missingPrices}</td>
                        <td>{number(row.oldestPriceMinutes, 0)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="mv2-empty">
                {t(
                  'We tellen onbekende aftrappen per duel. Gebruik van de kernvariant en ontbrekende prijzen tellen we per markt per duel.',
                )}
              </p>
            </section>
          )}

          {report.missed.length > 0 && (
            <section className="panel">
              <div className="panel-title">
                <h2>{t('Recent gemiste registraties')}</h2>
                <span>{t('Worden nooit achteraf ingevuld')}</span>
              </div>
              <ul className="mv2-missed">
                {report.missed.map((m) => (
                  <li key={`${m.fixture}-${m.kickoff}`}>
                    <span>{m.fixture}</span>
                    <span>{moment(m.kickoff)}</span>
                    <span>
                      {t(
                        m.reason === 'late-in-register'
                          ? 'Minder dan 24 uur vooraf bekend'
                          : 'Geen registratie in het tijdvenster',
                      )}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {(['trial', 'formal'] as const).map((phase) =>
            phase === 'formal' && report.phase !== 'closed' ? null : (
              <div className="mv2-export" key={phase}>
                <Download size={14} aria-hidden="true" />
                <strong>
                  {phase === 'trial'
                    ? t('Controle-export technische proef')
                    : t('Controle-export formele meting')}
                </strong>
                {Object.entries(marketNames).map(([market, name]) => (
                  <a
                    key={market}
                    href={`/api/model-v2/export?market=${market}&phase=${phase}`}
                    download={`model-v2-${phase}-${market}.json`}
                    aria-label={tr('{0} (JSON) · {1}', [
                      t(name),
                      phase === 'trial' ? t('Technische proef') : t('Formele meting'),
                    ])}
                  >
                    {t(name)} (JSON)
                  </a>
                ))}
              </div>
            ),
          )}
        </>
      )}
    </div>
  );
}
