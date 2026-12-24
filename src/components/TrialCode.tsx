import { useEffect, useState } from 'react';
import { t } from '../i18n';
import { readTrialCode, sharedCode } from '../lib/trial-code';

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
  return (
    <p className="friday-link">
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
      </button>
    </p>
  );
}
