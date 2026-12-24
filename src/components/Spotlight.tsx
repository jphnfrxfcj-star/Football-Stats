import { price, priceOr, decimal } from '../lib/format';
import DataNotice from './DataNotice';
import { tr, t, locale } from '../i18n';
import { useEffect, useState } from 'react';
import { ArrowRight, Sparkles, Clock3 } from 'lucide-react';
import { api, isDemo } from '../api';
import { useModelChoice } from '../lib/model-choice';
import type { SpotlightReport } from '../domain/spotlight';
import { Badge, SectionTitle, Shimmer, pct, dateLabel } from './ui';
export default function Spotlight({
  date,
  league = 'all',
  navigate,
}: {
  date: string;
  league?: string;
  navigate: (path: string) => void;
}) {
  const [report, setReport] = useState<SpotlightReport | null>(null),
    [error, setError] = useState(''),
    [retry, setRetry] = useState(0),
    [loading, setLoading] = useState(false);
  const [now, setNow] = useState(Date.now());
  // With Pro chosen, the cards use Pro for BTTS, Over 1.5 and Over 2.5.
  const model = useModelChoice();
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    const c = new AbortController();
    setReport(null);
    setLoading(true);
    setError('');
    api
      .spotlight(date, c.signal, model)
      .then((r) => {
        if (!c.signal.aborted) setReport(r);
      })
      .catch((e) => {
        if (!c.signal.aborted) setError(e.message);
      })
      .finally(() => {
        if (!c.signal.aborted) setLoading(false);
      });
    return () => c.abort();
  }, [date, retry, model]);
  const cards =
    report?.cards.filter(
      (c) =>
        (isDemo || Date.parse(c.fixture.kickoff) > now) &&
        (league === 'all' || c.fixture.league.id === league),
    ) ?? [];
  return (
    <section className="spotlight-section" aria-label={t('Spotlight')}>
      <SectionTitle
        eyebrow={t('UITGELICHT')}
        title={t('Spotlight')}
        aside={
          <span className="subtle">
            {t(dateLabel(date, true))}
            {t(' · vóór de aftrap')}
          </span>
        }
      />
      <p className="section-intro">
        {t(
          'Modelkansen met voldoende historie. Actuele odds kunnen een mogelijk prijsvoordeel laten zien.',
        )}
      </p>
      {!report && !error && (
        // Three cards in their final shape; the match list above already works.
        <div className="spotlight-grid" role="status" aria-label={t('Spotlight wordt berekend…')}>
          {[0, 1, 2].map((card) => (
            <article className="spotlight-card skeleton-card" key={card} aria-hidden="true">
              <div className="spotlight-top">
                <Shimmer text="Mogelijke value" />
                <Shimmer text="20 duels · hoog" />
              </div>
              <div className="spotlight-teams">
                <span className="team-badge normal">
                  <Shimmer className="shimmer-badge" />
                </span>
                <span>
                  <Shimmer text="Manchester City" />
                </span>
                <span className="team-badge normal">
                  <Shimmer className="shimmer-badge" />
                </span>
              </div>
              <div className="spotlight-pick">
                <h3>
                  <Shimmer text="Over 2.5 goals" />
                </h3>
                <strong>
                  <Shimmer text="00%" />
                </strong>
              </div>
              <div className="spotlight-prices">
                <Shimmer text="Modelquotering 0.00" />
                <Shimmer text="Unibet 0.00" />
              </div>
            </article>
          ))}
        </div>
      )}
      {error && (
        <div className="spotlight-placeholder">
          {t('Spotlight is tijdelijk niet beschikbaar.')}{' '}
          <button className="text-button" onClick={() => setRetry(retry + 1)}>
            {t('Opnieuw proberen')}
          </button>
        </div>
      )}
      <button className="text-button" disabled={loading} onClick={() => setRetry((n) => n + 1)}>
        {t(loading ? 'Spotlight laden…' : 'Spotlight en odds opnieuw laden')}
      </button>
      {report && (
        <>
          <DataNotice items={report.availability ?? []} />
          {cards.length ? (
            <div
              className="spotlight-grid"
              tabIndex={0}
              role="group"
              aria-label={t('Spotlight voorstellen')}
            >
              {cards.map((c) => {
                const fresh =
                  c.quote?.updatedAt &&
                  now - Date.parse(c.quote.updatedAt) >= 0 &&
                  now - Date.parse(c.quote.updatedAt) <= 900000;
                const value = fresh && c.edgePercent !== null && c.edgePercent > 0;
                return (
                  <article className="spotlight-card" key={c.fixture.id}>
                    <div className="spotlight-top">
                      <span className={value ? 'value-tag' : 'small-tag'}>
                        {t(value ? 'Mogelijke value' : 'Modelkans')}
                      </span>
                      <span className="subtle">
                        {t(c.probability.sampleSize)}
                        {t(' duels · ')}
                        {t(c.probability.confidence.toLowerCase())} {t('vertrouwen')}
                      </span>
                    </div>
                    <div className="spotlight-teams">
                      <Badge team={c.fixture.home} />
                      <span>
                        {t(c.fixture.home.name)}
                        <small>
                          {t('tegen ')}
                          {t(c.fixture.away.name)}
                        </small>
                      </span>
                      <Badge team={c.fixture.away} />
                    </div>
                    <div className="spotlight-pick">
                      <h3>{t(c.probability.label)}</h3>
                      <strong>{t(pct(c.probability.value))}</strong>
                    </div>
                    <div className="spotlight-prices">
                      <span>
                        {t('Modelquotering ')}
                        <b>{t(price(c.fairOdds))}</b>
                      </span>
                      <span>
                        {t(c.quote?.bookmaker ?? 'Bookmakerodds')}{' '}
                        <b>{t(priceOr(c.quote?.decimal))}</b>
                      </span>
                    </div>
                    {!c.quote && (
                      <p className="quote-age">
                        {t('Geen bookmakerprijs voor deze selectie beschikbaar.')}
                      </p>
                    )}
                    {c.quote && (
                      <p className="quote-age">
                        <Clock3 size={12} />
                        {t(
                          c.quote.updatedAt
                            ? tr('Quotering {0}{1}', [
                                new Date(c.quote.updatedAt).toLocaleString(locale()),
                                fresh ? '' : ' · verouderd',
                              ])
                            : 'Momentopname · quoteringstijdstip onbekend',
                        )}
                      </p>
                    )}
                    {value && (
                      <p className="value-explanation">
                        {t('Modelvoordeel +')}
                        {t(decimal(c.edgePercent!))}
                        {t('% · kans × odds − 1. Een modelsignaal, geen gegarandeerd rendement.')}
                      </p>
                    )}
                    <button
                      className="spotlight-link"
                      onClick={() => navigate(`/match/${c.fixture.id}`)}
                    >
                      {t('Bekijk onderbouwing ')}
                      <ArrowRight size={16} />
                    </button>
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="spotlight-placeholder">
              {t(
                'Geen geschikte wedstrijden: alleen komende duels met een bekende aftraptijd en minstens 10 recente wedstrijden per team komen in aanmerking.',
              )}
            </div>
          )}
          <p className="spotlight-note">
            {t(report.message)} {t(report.checked)}
            {t(
              ' wedstrijden gecontroleerd. Rangschikking: eerst positief modelvoordeel met recente odds, daarna modelkansen met bookmakerodds en overige modelkansen; maximaal één selectie per wedstrijd.',
            )}
          </p>
        </>
      )}
    </section>
  );
}
