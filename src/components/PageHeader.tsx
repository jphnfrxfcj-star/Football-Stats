import { ArrowLeft } from 'lucide-react';
import type { ReactNode } from 'react';
import { t } from '../i18n';

/** The same title, subtitle and action position on every page. */
export default function PageHeader({
  title,
  subtitle,
  actions,
  back,
}: {
  title: string;
  subtitle?: ReactNode;
  actions?: ReactNode;
  back?: { label: string; onClick: () => void };
}) {
  return (
    <header className="page-header">
      {back && (
        <button type="button" className="page-header-back" onClick={back.onClick}>
          <ArrowLeft size={16} aria-hidden="true" />
          {t(back.label)}
        </button>
      )}
      <div className="page-header-row">
        <h1>{t(title)}</h1>
        {actions}
      </div>
      {subtitle && <p>{t(subtitle)}</p>}
    </header>
  );
}
