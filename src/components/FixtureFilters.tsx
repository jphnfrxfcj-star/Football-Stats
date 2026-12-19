import { useSyncExternalStore } from 'react';
import { SlidersHorizontal } from 'lucide-react';
import type { Fixture, League } from '../domain/models';
import { t } from '../i18n';
import DayPicker from './DayPicker';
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
  fixtures: Pick<Fixture, 'league' | 'home' | 'away'>[];
  disabled: boolean;
  onDateChange: (date: string) => void;
  onLeagueChange: (league: string) => void;
  onTeamChange: (team: string) => void;
  analysis?: boolean;
}) {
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
  return (
    <div className={`filters${analysis ? ' match-picker-controls' : ''}`}>
      <DayPicker
        date={date}
        label={t(analysis ? 'Analysedatum' : 'Wedstrijddatum')}
        onChange={onDateChange}
      />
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
