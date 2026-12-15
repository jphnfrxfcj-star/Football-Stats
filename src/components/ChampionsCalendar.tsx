import { useEffect, useState } from 'react';
import { Trophy } from 'lucide-react';
import type { ChampionsDay, ChampionsMatch } from '../domain/champions';
import { locale, t, tr } from '../i18n';
import { cachedRead } from '../lib/read-cache';
import './ChampionsCalendar.css';

export const championsLeague = {
  id: 'uefa.champions',
  name: 'Champions League',
  country: '',
  logo: null,
  refs: [],
};

// A separate day read keeps European matches out of the analysis and odds caches.
export function useChampionsDay(date: string, enabled: boolean, retry: number) {
  const [result, setResult] = useState<{ date: string; day: ChampionsDay }>();
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    cachedRead<ChampionsDay>(
      `champions-league?date=${encodeURIComponent(date)}`,
      controller.signal,
      retry > 0,
      60_000,
    )
      .then((day) => {
        if (!controller.signal.aborted) setResult({ date, day });
      })
      .catch(() => {
        if (controller.signal.aborted) return;
        setResult((previous) => ({
          date,
          day:
            previous?.date === date && previous.day.observedAt
              ? { ...previous.day, status: 'stale' }
              : { status: 'unavailable', observedAt: null, matches: [] },
        }));
      });
    return () => controller.abort();
  }, [date, enabled, retry]);
  return result?.date === date ? result.day : undefined;
}

const phases: Record<string, string> = {
  'league-phase': 'Ligafase',
  'knockout-round-playoffs': 'Tussenronde',
  'round-of-16': 'Achtste finale',
  quarterfinals: 'Kwartfinale',
  semifinals: 'Halve finale',
  final: 'Finale',
};
function stage(match: ChampionsMatch) {
  return [
    t(phases[match.phase]),
    match.leg === 1 ? t('Heenwedstrijd') : match.leg === 2 ? t('Terugwedstrijd') : null,
  ]
    .filter(Boolean)
    .join(' · ');
}

function resultText(match: ChampionsMatch) {
  if (match.status === 'postponed') return t('Uitgesteld');
  if (match.status === 'cancelled') return t('Geannuleerd');
  if (match.status === 'live') return t('Bezig bij controle');
  if (match.status === 'scheduled')
    return match.kickoff
      ? new Date(match.kickoff).toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' })
      : t('Tijd onbekend');
  const score = match.extraTime ?? match.score;
  return (
    <>
      {score?.join(' – ') ?? t('Uitslag onbekend')}
      {match.extraTime && <small>{t('Na verlenging')}</small>}
      {match.penalties && <small>{tr('Strafschoppen {0}', [match.penalties.join('–')])}</small>}
    </>
  );
}

export default function ChampionsCalendar({ day }: { day: ChampionsDay }) {
  if (day.status === 'disabled' || (day.status === 'ready' && !day.matches.length)) return null;
  return (
    <section className="fixture-group champions-calendar" aria-label="Champions League">
      <div className="league-heading">
        <span className="league-symbol">
          <Trophy size={18} aria-hidden="true" />
        </span>
        <strong>Champions League</strong>
        {!!day.matches.length && (
          <span className="fixture-count">
            {day.matches.length}
            {t(day.matches.length === 1 ? ' wedstrijd' : ' wedstrijden')}
          </span>
        )}
      </div>
      {day.status === 'unavailable' ? (
        <p role="status">{t('De Europese kalender is tijdelijk niet beschikbaar.')}</p>
      ) : (
        <>
          {day.status === 'stale' && (
            <p role="status">{t('De Europese kalender is mogelijk verouderd.')}</p>
          )}
          {day.matches.map((match, index) => (
            <div key={match.id}>
              {stage(match) && (index === 0 || stage(match) !== stage(day.matches[index - 1])) && (
                <div className="league-subheading">
                  <span>{stage(match)}</span>
                </div>
              )}
              <div className="champions-row">
                <span>{match.home}</span>
                <strong>{resultText(match)}</strong>
                <span>{match.away}</span>
              </div>
            </div>
          ))}
          {day.observedAt && (
            <p>
              {tr('Kalender gecontroleerd op {0}', [
                new Date(day.observedAt).toLocaleString(locale(), {
                  dateStyle: 'medium',
                  timeStyle: 'short',
                }),
              ])}
            </p>
          )}
          {!!day.matches.length && (
            <p>
              <a href="https://www.football-data.org/" target="_blank" rel="noopener noreferrer">
                Football data provided by the Football-Data.org API
              </a>
            </p>
          )}
        </>
      )}
    </section>
  );
}
