import { isDemo } from '../api';
import { t } from '../i18n';
import { setModelChoice, useModelChoice } from '../lib/model-choice';

/** Global choice between Basis (current model) and Pro (M2 for BTTS/Over 2.5, M3 for Over 1.5). */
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
        {t('Basis')}
      </button>
      <button
        type="button"
        role="radio"
        aria-checked={choice === 'v2'}
        className={choice === 'v2' ? 'active' : undefined}
        disabled={isDemo}
        aria-label={t('Pro')}
        title={isDemo ? t('Pro draait alleen met echte gegevens.') : undefined}
        onClick={() => setModelChoice('v2')}
      >
        {t('Pro')}
      </button>
    </div>
  );
}
