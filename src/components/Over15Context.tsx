import type { AnalysisResponse } from '../api';
import { teamProfile } from '../analysis/over15-profile';
import type { Fixture } from '../domain/models';
import { t } from '../i18n';
import './Over15Context.css';

function profile(teamId: string, fixtures: Fixture[]) {
  const games = fixtures.flatMap((f) => {
    if (f.homeGoals == null || f.awayGoals == null) return [];
    return f.home.id === teamId
      ? [{ scored: f.homeGoals, conceded: f.awayGoals }]
      : [{ scored: f.awayGoals, conceded: f.homeGoals }];
  });
  const result = teamProfile(games);
  // A missing score could break an otherwise consecutive run.
  return { ...result, drought: games.length === fixtures.length ? result.drought : null };
}

const fraction = (hits: number, games: number) => (games ? hits + '/' + games : '—');

export default function Over15Context({ response }: { response: AnalysisResponse }) {
  const {
    data: { fixture },
    analysis,
  } = response;
  const sides = (['home', 'away'] as const).map((side) => {
    const team = fixture[side];
    const recent = profile(team.id, analysis[side][1].fixtures);
    const venue = profile(
      team.id,
      analysis[side === 'home' ? 'homeSplit' : 'awaySplit'][1].fixtures,
    );
    return { team, recent, venue };
  });
  return (
    <div className="panel over15-context">
      <table>
        <caption>{t('Over 1.5 · Wie maakte de goals?')}</caption>
        <thead>
          <tr>
            <th scope="col">{t('Laatste 10 duels')}</th>
            {sides.map(({ team }) => (
              <th key={team.id} scope="col">
                {team.name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          <tr>
            <th scope="row">{t('Over 1.5')}</th>
            {sides.map(({ team, recent }) => (
              <td key={team.id}>{fraction(recent.overs, recent.games)}</td>
            ))}
          </tr>
          <tr>
            <th scope="row">{t('Daarvan alleen door de tegenstander')}</th>
            {sides.map(({ team, recent }) => (
              <td key={team.id}>{fraction(recent.opponentOnly, recent.overs)}</td>
            ))}
          </tr>
          <tr>
            <th scope="row">{t('Opeenvolgende duels zonder goal')}</th>
            {sides.map(({ team, recent }) => (
              <td key={team.id}>
                {recent.games && recent.drought !== null ? recent.drought : '—'}
              </td>
            ))}
          </tr>
          <tr>
            <th scope="row">{t('Zelf 2+ goals thuis of uit')}</th>
            {sides.map(({ team, venue }, index) => (
              <td key={team.id}>
                {fraction(venue.twoPlus, venue.games)}
                <small>{t(index === 0 ? 'Thuis' : 'Uit')}</small>
              </td>
            ))}
          </tr>
        </tbody>
      </table>
    </div>
  );
}
