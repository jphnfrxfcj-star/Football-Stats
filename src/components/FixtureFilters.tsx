import { useSyncExternalStore } from 'react';
import { CalendarDays, SlidersHorizontal } from 'lucide-react';
import type { Fixture, League } from '../domain/models';
import { locale, t } from '../i18n';
import TeamFilter from './TeamFilter';

export default function FixtureFilters({
  date,
  league,
  team,
  leagues,
  fixtures,
  disabled,
  onDateChange,
  onLeagueChange,
  onTeamChange,
  analysis = false,
}: {
  date: string;
  league: string;
  team: string;
  leagues: League[];
  fixtures: Fixture[];
  disabled: boolean;
  onDateChange: (date: string) => void;
  onLeagueChange: (league: string) => void;
  onTeamChange: (team: string) => void;
  analysis?: boolean;
}) {
  const changeDate = (next: string) => {
    if (next && next !== date) onDateChange(next);
  };
  // Phones and tablets show the shorter label so the chip is not cut off.
  const compact = useSyncExternalStore(
    (notify) => {
      const query = window.matchMedia('(max-width: 1050px)');
      query.addEventListener('change', notify);
      return () => query.removeEventListener('change', notify);
    },
    () => window.matchMedia('(max-width: 1050px)').matches,
    () => false,
  );
  const day = (offset: number) => {
    const next = new Date(`${date}T12:00:00Z`);
    next.setUTCDate(next.getUTCDate() + offset);
    return next.toISOString().slice(0, 10);
  };
  const dayLabel = (iso: string, long: boolean) =>
    new Date(`${iso}T12:00:00Z`).toLocaleDateString(locale(), {
      weekday: 'short',
      day: 'numeric',
      ...(long ? { month: 'short' } : {}),
      timeZone: 'UTC',
    });
  return (
    <div className={`filters${analysis ? ' match-picker-controls' : ''}`}>
      <div className="day-strip" role="group" aria-label={t('Kies een dag')}>
        {[-1, 0, 1, 2].map((offset) => {
          const iso = day(offset);
          return (
            <button
              key={offset}
              type="button"
              className={offset === 0 ? 'active' : undefined}
              aria-pressed={offset === 0}
              onClick={() => changeDate(iso)}
            >
              {t(dayLabel(iso, offset === 0))}
            </button>
          );
        })}
      </div>
      <div className="date-switch">
        <label>
          <CalendarDays size={16} />
          <input
            aria-label={t(analysis ? 'Analysedatum' : 'Wedstrijddatum')}
            type="date"
            value={date}
            onChange={(e) => changeDate(e.target.value)}
          />
        </label>
      </div>
      <div className="select-wrap">
        <SlidersHorizontal size={16} />
        <select
          aria-label={t(analysis ? 'Competitie voor analyse' : 'Filter op competitie')}
          value={league}
          disabled={analysis && (disabled || !leagues.length)}
          onChange={(e) => {
            onLeagueChange(e.target.value);
            onTeamChange('');
          }}
        >
          <option value={analysis ? '' : 'all'}>
            {t(compact ? 'Competities' : 'Alle competities')}
          </option>
          {leagues.map((l) => (
            <option key={l.id} value={l.id}>
              {t(l.name)}
            </option>
          ))}
        </select>
      </div>
      <TeamFilter
        key={`${date}:${league}`}
        fixtures={fixtures}
        value={team}
        onChange={onTeamChange}
        disabled={disabled}
        label={t(analysis ? 'Ploeg voor analyse' : 'Filter op ploeg')}
      />
    </div>
  );
}
