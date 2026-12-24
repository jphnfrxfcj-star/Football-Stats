import { decimal } from '../lib/format';
import { t, tr, locale } from '../i18n';
import { assessComboPrice, type ComboPriceStatus } from '../analysis/combo-assessment';
import type { PerfectSelection } from '../analysis/combinations';
import type { OddsQuote } from '../domain/spotlight';
export const comboPriceLabels: Record<ComboPriceStatus, string> = {
  passes: 'Voldoet aan de experimentele margefilter; geen bewezen voordeel.',
  'insufficient-history': 'Onvoldoende historie voor de prijscontrole.',
  'unverified-price': 'Geen recente, controleerbare feedprijs.',
  'insufficient-margin': 'Te weinig modelmarge tegenover deze odd.',
};
export const comboComparisonLabels = {
  'both-above': 'Beide modellen boven break-even; geen bewezen voordeel.',
  disagree: 'De modellen spreken elkaar tegen over deze prijs.',
  'both-below': 'Beide modellen onder break-even bij deze prijs.',
  unavailable: 'Prijsbeoordeling niet beschikbaar.',
};
/** With Pro there is one estimate, so the models cannot disagree. */
const proComparisonLabels: Record<string, string> = {
  'both-above': 'Pro boven break-even; geen bewezen voordeel.',
  'both-below': 'Pro onder break-even bij deze prijs.',
};
export default function ComboAssessment({
  selection,
  quote,
  now,
}: {
  selection: PerfectSelection;
  quote: OddsQuote;
  now: number;
}) {
  const assessment = assessComboPrice(selection, quote, now);
  const model = selection.model;
  const percentage = (p: number | null | undefined) =>
    p == null ? t('onbekend') : `${decimal(p)}%`;
  const pro = typeof model?.proProbability === 'number' ? model.proProbability : null;
  const basis =
    typeof model?.weightedProbability === 'number' && typeof model?.goalsProbability === 'number'
      ? Math.min(model.weightedProbability, model.goalsProbability)
      : null;
  return (
    <div className="combo-assessment">
      <small className="combo-assessment-verdict" data-comparison={assessment.comparison}>
        {t(
          (pro !== null && proComparisonLabels[assessment.comparison]) ||
            comboComparisonLabels[assessment.comparison],
        )}
      </small>
      {assessment.comparison === 'unavailable' && (
        <small>{t(comboPriceLabels[assessment.status])}</small>
      )}
      <dl className="combo-assessment-figures">
        {pro !== null ? (
          <>
            <div>
              <dt>{t('Pro')}</dt>
              <dd>{percentage(pro)}</dd>
            </div>
            <div>
              <dt>{t('Basis')}</dt>
              <dd>{percentage(basis)}</dd>
            </div>
          </>
        ) : (
          <>
            <div>
              <dt>{t('Gewogen model')}</dt>
              <dd>{percentage(model?.weightedProbability)}</dd>
            </div>
            <div>
              <dt>{t('Goalsmodel')}</dt>
              <dd>{percentage(model?.goalsProbability)}</dd>
            </div>
          </>
        )}
        <div>
          <dt>{t('Break-even')}</dt>
          <dd>{percentage(assessment.implied)}</dd>
        </div>
      </dl>
      {quote.observedAt && (
        <small>
          {tr('Prijs waargenomen: {0}', [new Date(quote.observedAt).toLocaleString(locale())])}
        </small>
      )}
      {model && (
        <details>
          <summary>{t('Bekijk de uitgebreidere beoordeling')}</summary>
          <p>
            {tr(
              'Laatste 10: {0}/{1} thuisploeg · {2}/{3} uitploeg. Thuisreeks: {4}/{5} · uitreeks: {6}/{7}. H2H: {8}/{9}.',
              [
                model.homeRecent.successes,
                model.homeRecent.total,
                model.awayRecent.successes,
                model.awayRecent.total,
                model.homeVenue.successes,
                model.homeVenue.total,
                model.awayVenue.successes,
                model.awayVenue.total,
                model.h2h.successes,
                model.h2h.total,
              ],
            )}
          </p>
          <p>
            {tr(
              'Trend thuisploeg: {0}/{1} in de laatste 5, tegenover {2}/{3} daarvoor. Trend uitploeg: {4}/{5}, tegenover {6}/{7} daarvoor.',
              [
                model.homeLast5.successes,
                model.homeLast5.total,
                model.homePrevious5.successes,
                model.homePrevious5.total,
                model.awayLast5.successes,
                model.awayLast5.total,
                model.awayPrevious5.successes,
                model.awayPrevious5.total,
              ],
            )}
          </p>
          {model.h2hResults.length > 0 && (
            <p>
              {t('H2H van nieuw naar oud:')}{' '}
              {model.h2hResults
                .map(
                  (r) =>
                    `${r.date.slice(0, 10)}: ${t(r.hit === null ? 'onbekend' : r.hit ? 'wel uitgekomen' : 'niet uitgekomen')}`,
                )
                .join(' · ')}
            </p>
          )}
          <p>
            {t(
              'De reeksen overlappen en worden niet opgeteld. Het gewogen model telt ieder duel één keer, weegt recente duels en thuis/uit mee en geeft H2H minder gewicht, dat elke 365 dagen halveert. Het goalsmodel combineert aanval en verdediging. Beide schattingen zijn ongekalibreerd. Transfers, blessures en opstellingen zijn niet als afzonderlijke gegevens opgenomen.',
            )}
          </p>
        </details>
      )}
    </div>
  );
}
