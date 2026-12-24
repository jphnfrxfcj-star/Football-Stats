import { useEffect, useState } from 'react';
import { t } from '../i18n';
import { pushState, turnOff, turnOn, type PushState } from '../lib/push';

const texts: Record<PushState, string> = {
  install:
    'Zet Matchday eerst op je beginscherm: tik in Safari op de deelknop en kies ‘Zet op beginscherm’. Open de app daar en zet de melding hier aan.',
  unsupported: 'Deze browser ondersteunt geen meldingen.',
  blocked:
    'Meldingen staan geblokkeerd voor deze site. Je zet ze aan in de instellingen van je toestel.',
  off: 'Krijg vrijdag een seintje als de lijst klaarstaat om te beoordelen.',
  on: 'Je krijgt vrijdag een seintje als de lijst klaarstaat.',
};

/** One notification a week, for this device only. */
export default function PushPanel() {
  const [state, setState] = useState<PushState | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    pushState()
      .then(setState)
      .catch(() => setState('unsupported'));
  }, []);
  if (!state) return null;
  const change = async (action: () => Promise<PushState>) => {
    setBusy(true);
    setFailed(false);
    try {
      setState(await action());
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="panel push-panel">
      <div>
        <h2>{t('Melding op dit toestel')}</h2>
        <p>{t(texts[state])}</p>
        {failed && (
          <p className="friday-problem" role="alert">
            {t('De melding kon niet worden ingesteld. Probeer het opnieuw.')}
          </p>
        )}
      </div>
      {(state === 'off' || state === 'on') && (
        <button
          type="button"
          className="secondary-button"
          disabled={busy}
          onClick={() => void change(state === 'on' ? turnOff : turnOn)}
        >
          {t(busy ? 'Even geduld…' : state === 'on' ? 'Zet melding uit' : 'Zet melding aan')}
        </button>
      )}
    </section>
  );
}
