import { useEffect, useState } from 'react';
import { t } from '../i18n';
import { adoptTrialCode, readTrialCode, sharedCode } from '../lib/trial-code';

/** The anonymous code of this browser; a code in the link is taken over and then hidden. */
export function useTrialCode() {
  const [code] = useState(readTrialCode);
  useEffect(() => {
    if (sharedCode.test(window.location.hash))
      window.history.replaceState(window.history.state, '', window.location.pathname);
  }, []);
  return code;
}

export function TrialCodeLink({
  code,
  path,
  about,
}: {
  code: string;
  path: string;
  about: string;
}) {
  const [state, setState] = useState<'copied' | 'failed' | null>(null);
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [wrong, setWrong] = useState(false);
  return (
    <div className="friday-link">
      {t(about)}{' '}
      <button
        type="button"
        className="text-button"
        onClick={() =>
          navigator.clipboard
            .writeText(`${window.location.origin}${path}#proef=${code}`)
            .then(() => setState('copied'))
            .catch(() => setState('failed'))
        }
      >
        {t(
          state === 'copied'
            ? 'Link gekopieerd'
            : state === 'failed'
              ? 'De link kon niet worden gekopieerd.'
              : 'Kopieer link voor een ander toestel',
        )}
      </button>{' '}
      <button
        type="button"
        className="text-button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        {t('Link van een ander toestel plakken')}
      </button>
      {open && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (adoptTrialCode(text)) window.location.reload();
            else setWrong(true);
          }}
        >
          <input
            aria-label={t('Link van een ander toestel')}
            placeholder={t('Plak de link')}
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              setWrong(false);
            }}
          />
          <button type="submit" className="secondary-button">
            {t('Gebruik')}
          </button>
        </form>
      )}
      {wrong && <p role="alert">{t('Dit is geen geldige link. Kopieer hem opnieuw.')}</p>}
    </div>
  );
}
