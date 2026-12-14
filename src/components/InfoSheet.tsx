import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Info, X } from 'lucide-react';
import { t } from '../i18n';
import { useSwipeDismiss } from '../lib/use-swipe-dismiss';
import { useScrollLock } from '../lib/use-scroll-lock';

/**
 * Explanatory copy behind an ⓘ button. Opens as a bottom sheet on phones and a
 * small dialog on wider screens, instead of an inline disclosure triangle.
 */
export default function InfoSheet({
  label,
  title = label,
  className = '',
  children,
}: {
  label: string;
  title?: string;
  className?: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const titleId = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const close = () => {
    setOpen(false);
    trigger.current?.focus();
  };
  const swipe = useSwipeDismiss<HTMLDivElement>(close, open);
  useScrollLock(open, swipe);
  useEffect(() => {
    if (!open) return;
    const listener = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        trigger.current?.focus();
      }
    };
    window.addEventListener('keydown', listener);
    return () => window.removeEventListener('keydown', listener);
  }, [open]);
  return (
    <>
      <button
        ref={trigger}
        type="button"
        className={`info-trigger${className ? ` ${className}` : ''}`}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(true)}
      >
        <Info size={16} aria-hidden="true" />
        <span>{label}</span>
      </button>
      {open &&
        createPortal(
          <div className="modal-overlay info-sheet-overlay" onClick={close}>
            <div
              ref={swipe}
              role="dialog"
              aria-modal="true"
              aria-labelledby={titleId}
              className="modal info-sheet"
              onClick={(event) => event.stopPropagation()}
            >
              <span className="info-sheet-grip" aria-hidden="true" />
              <button
                type="button"
                className="icon-button close"
                onClick={close}
                aria-label={t('Sluiten')}
                autoFocus
              >
                <X size={20} />
              </button>
              <h2 id={titleId}>{title}</h2>
              <div
                className="info-sheet-body"
                onClick={(event) => {
                  // Links that open another screen take the sheet with them.
                  if ((event.target as Element).closest('.combo-match-link, [data-closes-sheet]'))
                    setOpen(false);
                }}
              >
                {children}
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
