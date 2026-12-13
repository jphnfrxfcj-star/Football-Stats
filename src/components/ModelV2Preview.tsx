import { ChevronDown, FlaskConical } from 'lucide-react';
import { locale, t, tr, useLanguage } from '../i18n';
import './ModelV2Preview.css';

const example = {
  home: 'Noorderlicht Sportvereniging van de Zilverduinen',
  away: 'Olympische Voetbalvereniging aan de Zilverrivier',
  asOf: '2026-09-12T12:00:00Z',
  price: { bookmaker: 'Poollicht Odds', decimal: 1.95, observedAt: '2026-09-12T11:31:00Z' },
  history: { home: '4/5', away: '3/5' },
  v1: 0.56,
  v2: 0.61,
};

export default function ModelV2Preview() {
  useLanguage();
  const formatDate = new Intl.DateTimeFormat(locale(), {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'UTC',
    timeZoneName: 'short',
  });
  const formatPercent = new Intl.NumberFormat(locale(), { style: 'percent' });
  const formatOdd = new Intl.NumberFormat(locale(), {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

  return (
    <section
      className="model-v2-preview"
      data-testid="model-v2-preview"
      aria-labelledby="model-v2-preview-title"
    >
      <div className="model-v2-preview-heading">
        <FlaskConical size={20} aria-hidden="true" />
        <div>
          <h2 id="model-v2-preview-title">{t('Model 2.0-proef')}</h2>
          <p>{t('Fictieve wedstrijd · beide ploegen scoren')}</p>
        </div>
      </div>
      <p className="model-v2-preview-fixture">
        {example.home}
        {' – '}
        {example.away}
      </p>
      <dl className="model-v2-preview-context">
        <div>
          <dt>{t('Kennistijdstip')}</dt>
          <dd>
            <time dateTime={example.asOf}>{formatDate.format(new Date(example.asOf))}</time>
          </dd>
        </div>
        <div>
          <dt>{t('Historische dekking')}</dt>
          <dd>{t('20/20 duels per ploeg')}</dd>
        </div>
      </dl>
      <div className="model-v2-preview-models">
        <div className="model-v2-preview-card">
          <h3>{t('Huidig model · v1')}</h3>
          <dl>
            <div className="model-v2-preview-estimate">
              <dt>{t('Modelschatting')}</dt>
              <dd>{formatPercent.format(example.v1)}</dd>
            </div>
            <div className="model-v2-preview-history">
              <dt>{t('Beide ploegen scoorden')}</dt>
              <dd>{tr('Thuis {0} · Uit {1}', [example.history.home, example.history.away])}</dd>
            </div>
          </dl>
        </div>
        <div className="model-v2-preview-card model-v2-preview-card-new">
          <h3>{t('Model 2.0 · M1')}</h3>
          <dl>
            <div className="model-v2-preview-estimate">
              <dt>{t('Modelschatting')}</dt>
              <dd>{formatPercent.format(example.v2)}</dd>
            </div>
            <div className="model-v2-preview-history">
              <dt>{t('Kalendergegevens')}</dt>
              <dd>{t('Europese kalender onvolledig')}</dd>
            </div>
          </dl>
        </div>
      </div>
      <dl className="model-v2-preview-price">
        <div>
          <dt>{t('Fictieve odd')}</dt>
          <dd>
            {formatOdd.format(example.price.decimal)} {' · '} {example.price.bookmaker}
          </dd>
        </div>
        <div>
          <dt>{t('Prijswaarneming')}</dt>
          <dd>
            <time dateTime={example.price.observedAt}>
              {formatDate.format(new Date(example.price.observedAt))}
            </time>
            <span className="model-v2-preview-stale">{t('Verouderde prijs')}</span>
          </dd>
        </div>
      </dl>
      <details className="model-v2-preview-details">
        <summary>
          {t('Bekijk de onderbouwing')}
          <ChevronDown size={16} aria-hidden="true" />
        </summary>
        <div>
          <p>
            {t(
              'Bij een drempel van 80% moet elke ploeg minstens vier van vijf duels halen. De uitploeg haalt die drempel hier niet.',
            )}
          </p>
          <p>
            {t(
              'Model 2.0 gebruikt in dit voorbeeld het kernmodel met Elo. Het Europese kalenderblok is buiten de berekening gelaten.',
            )}
          </p>
          <p>
            {t(
              'De prijs was op het kennistijdstip ouder dan 15 minuten en telt daarom niet mee voor een prijsvergelijking.',
            )}
          </p>
        </div>
      </details>
    </section>
  );
}
