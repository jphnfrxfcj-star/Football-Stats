import { isDemo } from '../api';
import { t } from '../i18n';
import { setModelChoice, useModelChoice } from '../lib/model-choice';

/** Global display choice between the current model and the Model 2.0 trial. */
export default function ModelSwitch() {
  const choice = useModelChoice();
  return (
    <div className="model-switch" role="radiogroup" aria-label={t('Model')}>
      <span className="model-switch-label" aria-hidden="true">
        {t('Model')}
      </span>
      <button
        type="button"
        role="radio"
        aria-checked={choice === 'current'}
        className={choice === 'current' ? 'active' : undefined}
        onClick={() => setModelChoice('current')}
      >
        {t('Huidig')}
      </button>
      <button
        type="button"
        role="radio"
        aria-checked={choice === 'v2'}
        className={choice === 'v2' ? 'active' : undefined}
        disabled={isDemo}
        aria-label={t('Model 2.0 (proef)')}
        title={isDemo ? t('Model 2.0 draait alleen met echte gegevens.') : undefined}
        onClick={() => setModelChoice('v2')}
      >
        <span className="model-switch-word">{t('Model ')}</span>
        {t('2.0')}
        <span className="model-switch-tag">{t('proef')}</span>
      </button>
    </div>
  );
}
