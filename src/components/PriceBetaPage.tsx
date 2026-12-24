import { useEffect, useState } from 'react';
import { isDemo } from '../api';
import {
  bestPrices,
  expectedValue,
  fairOdd,
  largestMove,
  type BetaMatch,
  type PriceBeta,
  type PriceBetaResponse,
} from '../domain/priceBeta';
import { ownLeagues } from '../domain/fridayReport';
import { locale, t, tr } from '../i18n';
import { price, priceOr } from '../lib/format';
import { kickoffTime, leagueNames, percent, sideNames, signedPercent } from '../lib/trial-labels';
import PageHeader from './PageHeader';
import RefreshButton from './RefreshButton';
import { usePageActive } from './RetainedPage';
import WeekendTeams from './WeekendTeams';
import { ErrorBox, Loading } from './ui';
import './FridayPage.css';
import './PriceBetaPage.css';

function MatchDetails({ match }: { match: BetaMatch }) {
  const move = largestMove(match);
  return (
    <li>
      <details>
        <summary>
          <span>
            <WeekendTeams league={match.league} home={match.home} away={match.away} />
            <small>
              {leagueNames[match.league]} · {kickoffTime(match.kickoff)}
            </small>
          </span>
          <span className="beta-move">
            <strong>{t(sideNames[move.side])}</strong>
            <small>
              {percent(move.now)} → {percent(move.close)}
            </small>
          </span>
        </summary>
        <table>
          <thead>
            <tr>
              <td />
              <th scope="col">{t('Nu')}</th>
              <th scope="col">{t('Slot')}</th>
              <th scope="col">{t('Vanaf')}</th>
              <th scope="col">Unibet</th>
            </tr>
          </thead>
          <tbody>
            {match.outcomes.map((o) => (
              <tr
                key={o.side}
                className={(expectedValue(o) ?? 0) > 0 ? 'beta-positive' : undefined}
              >
                <th scope="row">{t(sideNames[o.side])}</th>
                <td>{percent(o.now)}</td>
                <td>{percent(o.close)}</td>
                <td>{price(fairOdd(o))}</td>
                <td>{priceOr(o.odd)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </li>
  );
}

export default function PriceBetaPage({ navigate }: { navigate: (path: string) => void }) {
  const active = usePageActive();
  const [data, setData] = useState<PriceBeta | null>(null);
  const [busy, setBusy] = useState(true);
  const [failed, setFailed] = useState(false);
  const [refused, setRefused] = useState(false);
  const [retry, setRetry] = useState(0);
  const [league, setLeague] = useState('own');
  useEffect(() => {
    if (isDemo || !active) return;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    // A calculation takes well under a minute; stop asking after two.
    const read = async (attempt: number) => {
      try {
        const response = await fetch('/proef/slotprijs', {
          signal: AbortSignal.any([controller.signal, AbortSignal.timeout(20000)]),
        });
        if (!response.ok) throw Error();
        const result = (await response.json()) as PriceBetaResponse;
        if (controller.signal.aborted) return;
        if (result.data) setData(result.data);
        setRefused(!!result.refused);
        if (result.busy && attempt < 24) timer = setTimeout(() => void read(attempt + 1), 5000);
        else {
          setBusy(false);
          setFailed(!result.data);
        }
      } catch {
        if (controller.signal.aborted) return;
        setBusy(false);
        setFailed(true);
      }
    };
    setBusy(true);
    setFailed(false);
    void read(0);
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [active, retry]);

  const now = Date.now();
  const coming = (data?.matches ?? []).filter((m) => Date.parse(m.kickoff) > now);
  const leagues = [...new Set(coming.map((m) => m.league))].sort((a, b) =>
    leagueNames[a].localeCompare(leagueNames[b]),
  );
  const chosen = league === 'all' || leagues.includes(league) ? league : 'own';
  const matches = coming.filter((m) =>
    chosen === 'own' ? ownLeagues.includes(m.league) : chosen === 'all' || m.league === chosen,
  );
  const best = bestPrices(matches, now).slice(0, 10);
  const priced = matches.some((m) => m.outcomes.some((o) => o.odd !== null));
  return (
    <div className="friday-page beta-page">
      <PageHeader
        back={{ label: 'Opvolging', onClick: () => navigate('/opvolging') }}
        title="Slotprijsmodel"
        subtitle="Bèta · voorspelt waar de odds naartoe gaan tegen de aftrap. Winst is niet bewezen."
        actions={
          !isDemo && (
            <RefreshButton
              label="Slotprijsmodel bijwerken"
              loading={busy}
              onClick={() => setRetry((n) => n + 1)}
            />
          )
        }
      />
      {isDemo ? (
        <div className="empty-state">
          <h3>{t('Alleen beschikbaar met echte gegevens')}</h3>
        </div>
      ) : !data ? (
        failed ? (
          <ErrorBox
            message={t('Het slotprijsmodel kon niet worden geladen.')}
            retry={() => setRetry((n) => n + 1)}
          />
        ) : (
          <div>
            <Loading />
            <p className="beta-note" role="status">
              {t('Het model rekent met de odds van nu. Dat duurt ongeveer een halve minuut.')}
            </p>
          </div>
        )
      ) : !coming.length ? (
        <div className="empty-state">
          <h3>{t('Nog geen wedstrijden')}</h3>
          <p>
            {t(
              'Het model heeft de eerste marktprijzen nodig. Die verschijnen meestal op vrijdag voor het weekend en op dinsdag voor de week.',
            )}
          </p>
        </div>
      ) : (
        <>
          <label className="beta-filter">
            <span>{t('Competitie')}</span>
            <select value={chosen} onChange={(e) => setLeague(e.target.value)}>
              <option value="own">{t('Jouw competities')}</option>
              <option value="all">{t('Alle competities')}</option>
              {leagues.map((l) => (
                <option key={l} value={l}>
                  {leagueNames[l]}
                </option>
              ))}
            </select>
          </label>
          <section className="panel">
            <div className="panel-title">
              <h2>{t('Verwacht voordeel')}</h2>
              <span>
                {tr('Berekend {0}', [
                  new Date(data.checkedAt).toLocaleString(locale(), {
                    weekday: 'short',
                    hour: '2-digit',
                    minute: '2-digit',
                    timeZone: 'Europe/Brussels',
                  }),
                ])}
              </span>
            </div>
            <p>
              {t(
                'Odds van Unibet die volgens het model hoger staan dan ze bij de aftrap waard zijn. Alleen odds van 1,50 tot 4,00.',
              )}
            </p>
            {refused && (
              <p role="status">
                {t(
                  priced
                    ? 'Unibet geeft nu geen nieuwe odds door. Dit zijn de laatst bekende.'
                    : 'Unibet geeft nu geen odds door. Vergelijk zelf hieronder: een odd boven Vanaf heeft volgens het model waarde.',
                )}
              </p>
            )}
            {!priced && refused ? null : !best.length ? (
              <strong>{t('Nu geen enkele odd met verwacht voordeel. Dat komt vaak voor.')}</strong>
            ) : (
              <ul className="friday-picks">
                {best.map(({ match, side, odd, value }) => (
                  <li key={match.id}>
                    <div>
                      <WeekendTeams league={match.league} home={match.home} away={match.away} />
                      <small>
                        {leagueNames[match.league]} · {kickoffTime(match.kickoff)}
                      </small>
                    </div>
                    <div>
                      <strong>
                        {t(sideNames[side])} · {price(odd)}
                      </strong>
                      <small>{tr('Waarde {0}', [signedPercent(value)])}</small>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <section className="panel">
            <div className="panel-title">
              <h2>{t('Alle wedstrijden')}</h2>
              <span>{matches.length}</span>
            </div>
            <p>
              {t(
                'Nu is de kans volgens de markt, Slot de verwachte kans bij de aftrap. Vanaf is de laagste odd die volgens het model waarde heeft.',
              )}
            </p>
            {!matches.length && <strong>{t('Geen wedstrijden in deze selectie.')}</strong>}
            <ul className="beta-matches">
              {matches.map((m) => (
                <MatchDetails key={m.id} match={m} />
              ))}
            </ul>
          </section>
        </>
      )}
    </div>
  );
}
