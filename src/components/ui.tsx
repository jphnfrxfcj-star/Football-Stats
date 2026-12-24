import { decimal } from '../lib/format';
import { tr, t, locale } from '../i18n';
import { useState } from 'react';
import { clubLogo } from '../domain/club-assets';
import { ShieldCheck, Info } from 'lucide-react';
import type { Team } from '../domain/models';
import type { Frequency } from '../analysis/engine';
export const pct = (n: number | null) => (n === null ? '—' : `${Math.round(n)}%`);
export const num = (n: number | null, decimals = 1) => (n === null ? '—' : decimal(n, decimals));
export const time = (date: string) =>
  new Date(date).toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' });
export const dateLabel = (date: string, short = false) =>
  new Date(`${date.slice(0, 10)}T12:00:00`).toLocaleDateString(
    locale(),
    short ? { day: 'numeric', month: 'short' } : { weekday: 'long', day: 'numeric', month: 'long' },
  );
export function Badge({
  team,
  size = 'normal',
}: {
  team: Team;
  size?: 'small' | 'normal' | 'large';
}) {
  const logo = clubLogo(team.name) ?? team.logo;
  const [failedLogo, setFailedLogo] = useState<string | null>(null);
  return (
    <span
      className={`team-badge ${size}`}
      style={{ '--team-color': team.color } as React.CSSProperties}
    >
      {logo && failedLogo !== logo ? (
        <img
          src={logo}
          alt={''}
          decoding="async"
          width={size === 'large' ? 50 : size === 'small' ? 23 : 30}
          height={size === 'large' ? 50 : size === 'small' ? 23 : 30}
          onError={() => setFailedLogo(logo)}
        />
      ) : (
        <>
          <ShieldCheck size={size === 'large' ? 36 : 21} />
          {/* Without a crest the short name tells the teams apart. */}
          <span>{t(team.shortName)}</span>
        </>
      )}
    </span>
  );
}
export function Form({ results }: { results: string[] }) {
  return (
    <span className="form-badges">
      {results
        .slice(0, 5)
        .reverse()
        .map((r, i) => (
          <span
            key={i}
            className={`form-result ${r}`}
            title={t(r === 'W' ? 'Winst' : r === 'D' ? 'Gelijk' : 'Verlies')}
          >
            {t(r)}
          </span>
        ))}
    </span>
  );
}
export function SectionTitle({
  eyebrow,
  title,
  aside,
}: {
  eyebrow?: string;
  title: string;
  aside?: React.ReactNode;
}) {
  return (
    <div className="section-title">
      <div>
        {eyebrow && <div className="eyebrow">{t(eyebrow)}</div>}
        <h2>{t(title)}</h2>
      </div>
      {t(aside)}
    </div>
  );
}
export function FrequencyCell({ value }: { value: Frequency }) {
  return (
    <div className="frequency-cell">
      <span>{t(pct(value.percentage))}</span>
      <small>
        {t(value.total ? tr('{0}/{1} duels', [value.successes, value.total]) : 'Onvoldoende data')}
      </small>
      <div className="tiny-track">
        <i style={{ width: `${value.percentage ?? 0}%` }} />
      </div>
    </div>
  );
}
export function Loading() {
  return (
    <div className="loading" role="status">
      <span className="spinner" />
      {t('Wedstrijdgegevens laden…')}
    </div>
  );
}
export function ErrorBox({ message, retry }: { message: string; retry: () => void }) {
  return (
    <div className="empty-state" role="alert">
      <Info size={25} />
      <h3>{t('Gegevens niet beschikbaar')}</h3>
      <p>{t(message)}</p>
      <button className="secondary-button" onClick={retry}>
        {t('Opnieuw proberen')}
      </button>
    </div>
  );
}

export const ratio = (f: Frequency) => (f.total ? `${f.successes}/${f.total}` : '—');

/**
 * A shimmering placeholder. The invisible `text` gives it the size of the content
 * that will replace it, so nothing moves when the real data arrives.
 */
export function Shimmer({ text = ' ', className }: { text?: string; className?: string }) {
  return (
    <span className={`shimmer${className ? ` ${className}` : ''}`} aria-hidden="true">
      {text}
    </span>
  );
}

/** A match row in the shape of FixtureRow, for lists that are still loading. */
export function SkeletonFixtureRow({
  className,
  children,
}: {
  className?: string;
  children?: React.ReactNode;
}) {
  return (
    <div
      className={`fixture-row skeleton-row${children ? ' has-odds' : ''}${className ? ` ${className}` : ''}`}
      aria-hidden="true"
    >
      <div className="fixture-time">
        <strong>
          <Shimmer text="00:00" />
        </strong>
      </div>
      <div className="fixture-team home">
        <span>
          <Shimmer text="Manchester City" />
        </span>
        <span className="team-badge normal">
          <Shimmer className="shimmer-badge" />
        </span>
      </div>
      <span className="fixture-vs" />
      <div className="fixture-team away">
        <span className="team-badge normal">
          <Shimmer className="shimmer-badge" />
        </span>
        <span>
          <Shimmer text="Brighton" />
        </span>
      </div>
      {children}
    </div>
  );
}
