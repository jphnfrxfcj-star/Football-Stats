import type { ReactNode } from 'react';
import { ArrowRight, MapPin } from 'lucide-react';
import type { Fixture } from '../domain/models';
import { t } from '../i18n';
import { Badge, time } from './ui';

/** Live, finished, or past its known kickoff without a result yet. */
export function hasStarted(f: Fixture, now = Date.now()) {
  return (
    f.status === 'live' ||
    f.status === 'finished' ||
    (f.status === 'scheduled' && f.kickoffKnown !== false && Date.parse(f.kickoff) <= now)
  );
}

// A match without a live feed counts as in progress for about two hours after kickoff.
const PLAYING_MS = 120 * 60000;

export default function FixtureRow({
  fixture: f,
  navigate,
  now = Date.now(),
  children,
  className = '',
}: {
  fixture: Fixture;
  navigate: (path: string) => void;
  now?: number;
  children?: ReactNode;
  className?: string;
}) {
  const scored = f.homeGoals !== null && f.awayGoals !== null;
  const outcome = (goals: number | null, other: number | null) =>
    f.status === 'finished' && goals !== null && other !== null
      ? goals > other
        ? ' winner'
        : goals < other
          ? ' loser'
          : ''
      : '';
  const pending = f.status === 'scheduled' && hasStarted(f, now);
  const playing = f.status === 'live' || (pending && now - Date.parse(f.kickoff) < PLAYING_MS);
  const short = pending
    ? playing
      ? 'Bezig'
      : 'Uitslag volgt'
    : f.status === 'finished'
      ? 'Einde'
      : f.status === 'live'
        ? 'Live'
        : f.status === 'postponed'
          ? 'Uitg.'
          : f.status === 'cancelled'
            ? 'Geann.'
            : null;
  return (
    <button
      className={`fixture-row${children ? ' has-odds' : ''}${scored ? ' has-score' : ''} status-${f.status}${playing ? ' is-playing' : ''}${pending && !playing ? ' is-awaiting' : ''}${className ? ` ${className}` : ''}`}
      onClick={() => navigate(`/match/${f.id}`)}
    >
      <div className="fixture-time">
        <strong>{t(f.kickoffKnown === false ? 'Tijd volgt' : time(f.kickoff))}</strong>
        <span>
          {t(
            f.status === 'finished'
              ? 'Afgelopen'
              : f.status === 'live'
                ? 'Bezig'
                : f.status === 'postponed'
                  ? 'Uitgesteld'
                  : f.status === 'cancelled'
                    ? 'Geannuleerd'
                    : pending
                      ? playing
                        ? 'Bezig'
                        : 'Uitslag volgt'
                      : 'Gepland',
          )}
        </span>
        {short && <em className="fixture-short">{t(short)}</em>}
      </div>
      <div className={`fixture-team home${outcome(f.homeGoals, f.awayGoals)}`}>
        <span title={t(f.home.name)}>{t(f.home.name)}</span>
        <Badge team={f.home} />
        {scored && (
          <b className="team-score" aria-hidden="true">
            {t(f.homeGoals)}
          </b>
        )}
      </div>
      <span className={scored ? 'fixture-vs score' : 'fixture-vs'}>
        {t(scored ? `${f.homeGoals} – ${f.awayGoals}` : 'vs')}
      </span>
      <div className={`fixture-team away${outcome(f.awayGoals, f.homeGoals)}`}>
        <Badge team={f.away} />
        <span title={t(f.away.name)}>{t(f.away.name)}</span>
        {scored && (
          <b className="team-score" aria-hidden="true">
            {t(f.awayGoals)}
          </b>
        )}
      </div>
      {f.status === 'finished' && scored && (
        <span className="fixture-facts" aria-hidden="true">
          {f.halfHomeGoals !== null && f.halfAwayGoals !== null && (
            <span>
              {t('Rust ')}
              {t(f.halfHomeGoals)}
              {'–'}
              {t(f.halfAwayGoals)}
            </span>
          )}
          <span className={f.homeGoals! + f.awayGoals! > 2 ? 'met' : undefined}>
            {t('Over 2.5')}
          </span>
          <span className={f.homeGoals! > 0 && f.awayGoals! > 0 ? 'met' : undefined}>
            {t('BTTS')}
          </span>
        </span>
      )}
      {children}
      <span className="fixture-venue">
        <MapPin size={14} />
        {t(f.league.name)}
      </span>
      <span className="analyze-link">
        {t(f.status === 'finished' ? 'Recap' : 'Analyse')} <ArrowRight size={16} />
      </span>
    </button>
  );
}
