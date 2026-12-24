import { weekendLogo } from '../domain/weekend-logos';
import { Badge } from './ui';

/** Both clubs under each other with their crest, as in the odds list. */
export default function WeekendTeams({
  league,
  home,
  away,
}: {
  league: string;
  home: string;
  away: string;
}) {
  return (
    <span className="weekend-teams">
      {[home, away].map((name, i) => (
        <span key={i}>
          <Badge
            size="small"
            team={{
              id: name,
              name,
              shortName: '',
              logo: weekendLogo(league, name),
              color: 'var(--color-text-muted)',
              refs: [],
            }}
          />
          <strong>{name}</strong>
        </span>
      ))}
    </span>
  );
}
