import { X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { isDemo } from '../api';
import {
  betResult,
  legValue,
  marketScores,
  matchKey,
  maxLegs,
  stakeResult,
  totalOdd,
  type Bet,
  type SettledLeg,
} from '../domain/bets';
import { locale, t, tr } from '../i18n';
import { readDraft, writeDraft, type DraftLeg } from '../lib/bet-draft';
import { price } from '../lib/format';
import { kickoffTime, leagueNames, percent, sideNames, signedPercent } from '../lib/trial-labels';
import PageHeader from './PageHeader';
import RefreshButton from './RefreshButton';
import { usePageActive } from './RetainedPage';
import { TrialCodeLink, useTrialCode } from './TrialCode';
import WeekendTeams from './WeekendTeams';
import { ErrorBox, Loading } from './ui';
import './FridayPage.css';
import './BetsPage.css';

const euro = (n: number, sign = false) =>
  n.toLocaleString(locale(), {
    style: 'currency',
    currency: 'EUR',
    signDisplay: sign ? 'exceptZero' : 'auto',
  });
const number = (text: string) => {
  const n = Number(text.trim().replace(',', '.'));
  return text.trim() && Number.isFinite(n) ? n : null;
};
const results = { open: 'Open', won: 'Gewonnen', lost: 'Verloren' } as const;
const kickoffDay = (iso: string) =>
  new Date(iso).toLocaleDateString(locale(), {
    day: 'numeric',
    month: 'short',
    timeZone: 'Europe/Brussels',
  });
const mark = (hit: boolean | undefined) => (hit === undefined ? '' : hit ? ' ✓' : ' ✗');

function Draft({
  legs,
  busy,
  problem,
  change,
  save,
  navigate,
}: {
  legs: DraftLeg[];
  busy: boolean;
  problem: string | null;
  change: (legs: DraftLeg[]) => void;
  save: (stake: number | null) => void;
  navigate: (path: string) => void;
}) {
  const [stake, setStake] = useState('');
  // What is typed stays visible, also while it is not a price yet.
  const [typed, setTyped] = useState<Record<string, string>>({});
  const amount = number(stake);
  const complete = legs.every((l) => l.odd !== null && l.odd > 1);
  const valid = complete && (!stake.trim() || (amount !== null && amount > 0));
  return (
    <section className="panel">
      <div className="panel-title">
        <h2>{t('Nieuwe bet')}</h2>
        {legs.length > 1 && complete && (
          <span>
            {tr('Combi van {0} · odd {1}', [
              legs.length,
              price(totalOdd(legs as { odd: number }[])),
            ])}
          </span>
        )}
      </div>
      {!legs.length ? (
        <p>
          {t(
            'Open een wedstrijd, tik op een markt en kies ‘Noteer als bet’. Dat kan tot aan de aftrap.',
          )}
        </p>
      ) : (
        <ul className="bet-draft">
          {legs.map((leg) => {
            const key = matchKey(leg);
            return (
              <li key={key}>
                <div>
                  <WeekendTeams league={leg.league} home={leg.home} away={leg.away} />
                  <small>
                    {leagueNames[leg.league]} · {kickoffTime(leg.kickoff)}
                  </small>
                </div>
                <div className="bet-choice">
                  <label>
                    <span>{t(sideNames[leg.side])}</span>
                    <input
                      inputMode="decimal"
                      maxLength={7}
                      placeholder={t('Odd')}
                      value={typed[key] ?? (leg.odd === null ? '' : price(leg.odd))}
                      onChange={(e) => {
                        setTyped({ ...typed, [key]: e.target.value });
                        const odd = number(e.target.value);
                        change(legs.map((l) => (l === leg ? { ...l, odd } : l)));
                      }}
                    />
                  </label>
                  <button
                    type="button"
                    className="icon-button"
                    aria-label={tr('Verwijder {0} – {1}', [leg.home, leg.away])}
                    onClick={() => change(legs.filter((l) => l !== leg))}
                  >
                    <X size={16} />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {problem && (
        <p className="friday-problem" role="alert">
          {t(problem)}
        </p>
      )}
      <div className="bet-actions">
        {legs.length > 0 && (
          <>
            <label>
              <span>{t('Inzet in euro (mag leeg)')}</span>
              <input
                inputMode="decimal"
                maxLength={9}
                value={stake}
                onChange={(e) => setStake(e.target.value)}
              />
            </label>
            <button
              type="button"
              className="bet-save"
              disabled={!valid || busy}
              onClick={() => save(amount)}
            >
              {t(busy ? 'Bewaren…' : 'Bewaar bet')}
            </button>
          </>
        )}
        {legs.length < maxLegs && (
          <button type="button" className="secondary-button" onClick={() => navigate('/analyse')}>
            {t(legs.length ? 'Nog een wedstrijd' : 'Kies een wedstrijd')}
          </button>
        )}
      </div>
    </section>
  );
}

function LegDetails({ leg, teams }: { leg: SettledLeg; teams: boolean }) {
  const value = legValue(leg);
  return (
    <li>
      <div>
        {teams && <WeekendTeams league={leg.league} home={leg.home} away={leg.away} />}
        <small>
          {leagueNames[leg.league]} · {kickoffDay(leg.kickoff)}, {kickoffTime(leg.kickoff)}
        </small>
      </div>
      <div>
        <strong>
          {t(sideNames[leg.side])} · {price(leg.odd)}
          {mark(leg.hit)}
        </strong>
        <small>
          {value === null
            ? t(leg.hit === undefined ? 'Slotprijs volgt met de uitslag' : 'Geen slotprijs')
            : tr('Slot {0} · {1}', [price(1 / leg.close!), signedPercent(value)])}
        </small>
      </div>
    </li>
  );
}

function BetRow({ bet, remove }: { bet: Bet; remove: (id: string) => void }) {
  const [sure, setSure] = useState(false);
  const result = betResult(bet);
  const [first] = bet.legs;
  const single = bet.legs.length === 1;
  return (
    <li>
      <details>
        <summary>
          <span>
            {single ? (
              <WeekendTeams league={first.league} home={first.home} away={first.away} />
            ) : (
              <strong>{tr('Combi van {0}', [bet.legs.length])}</strong>
            )}
            <small>
              {single ? t(sideNames[first.side]) : kickoffDay(first.kickoff)} ·{' '}
              {price(totalOdd(bet.legs))}
              {bet.stake !== null && ` · ${euro(bet.stake)}`}
            </small>
          </span>
          <span className={`bet-result ${result}`}>{t(results[result])}</span>
        </summary>
        <ul className="friday-picks">
          {bet.legs.map((leg) => (
            <LegDetails key={matchKey(leg)} leg={leg} teams={!single} />
          ))}
        </ul>
        <button
          type="button"
          className="text-button"
          onClick={() => (sure ? remove(bet.id) : setSure(true))}
          onBlur={() => setSure(false)}
        >
          {t(sure ? 'Tik nog eens om te verwijderen' : 'Verwijder bet')}
        </button>
      </details>
    </li>
  );
}

export default function BetsPage({ navigate }: { navigate: (path: string) => void }) {
  const active = usePageActive();
  const code = useTrialCode();
  const [draft, setDraft] = useState<DraftLeg[]>(readDraft);
  const [bets, setBets] = useState<Bet[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  const [saved, setSaved] = useState(0);
  useEffect(() => {
    if (active) setDraft(readDraft());
  }, [active]);
  useEffect(() => {
    if (isDemo || !active || !code) return;
    const controller = new AbortController();
    setFailed(false);
    fetch('/proef/bets', {
      headers: { 'x-proef-code': code },
      signal: AbortSignal.any([controller.signal, AbortSignal.timeout(25000)]),
    })
      .then(async (r) => {
        if (!r.ok) throw Error();
        setBets((await r.json()) as Bet[]);
      })
      .catch(() => !controller.signal.aborted && setFailed(true));
    return () => controller.abort();
  }, [active, code, retry]);

  const change = (legs: DraftLeg[]) => {
    setDraft(legs);
    writeDraft(legs);
    setProblem(null);
  };
  async function send(path: string, init: RequestInit) {
    setBusy(true);
    setProblem(null);
    try {
      const r = await fetch('/proef/bets' + path, {
        ...init,
        headers: { 'content-type': 'application/json', 'x-proef-code': code! },
        signal: AbortSignal.timeout(15000),
      });
      if (r.status === 409) {
        setProblem('Een van deze wedstrijden is al begonnen. Je kunt de bet niet meer noteren.');
        return false;
      }
      if (!r.ok) throw Error();
      setBets((await r.json()) as Bet[]);
      return true;
    } catch {
      setProblem('Dat is niet gelukt. Probeer het opnieuw.');
      return false;
    } finally {
      setBusy(false);
    }
  }

  const scores = marketScores(bets ?? []);
  const money = stakeResult(bets ?? []);
  return (
    <div className="friday-page bets-page">
      <PageHeader
        back={{ label: 'Opvolging', onClick: () => navigate('/opvolging') }}
        title="Mijn bets"
        subtitle="Noteer je bets vóór de aftrap en vergelijk jouw odds met de slotprijs."
        actions={
          !isDemo && (
            <RefreshButton
              label="Mijn bets bijwerken"
              loading={!!code && !bets && !failed}
              onClick={() => {
                setBets(null);
                setRetry((n) => n + 1);
              }}
            />
          )
        }
      />
      {isDemo ? (
        <div className="empty-state">
          <h3>{t('Alleen beschikbaar met echte gegevens')}</h3>
        </div>
      ) : !code ? (
        <div className="empty-state">
          <h3>{t('Je browser bewaart geen gegevens. Bets noteren kan daarom niet.')}</h3>
        </div>
      ) : (
        <>
          <Draft
            key={saved}
            legs={draft}
            busy={busy}
            problem={problem}
            change={change}
            navigate={navigate}
            save={async (stake) => {
              const body = JSON.stringify({ stake, legs: draft });
              if (!(await send('', { method: 'POST', body }))) return;
              change([]);
              // A fresh form for the next bet.
              setSaved((n) => n + 1);
            }}
          />
          {failed ? (
            <ErrorBox
              message={t('Je bets konden niet worden geladen.')}
              retry={() => setRetry((n) => n + 1)}
            />
          ) : !bets ? (
            <Loading />
          ) : (
            bets.length > 0 && (
              <>
                {scores.length > 0 && (
                  <section className="panel">
                    <div className="panel-title">
                      <h2>{t('Per markt')}</h2>
                      {money.n > 0 && (
                        <span>
                          {tr('{0} op {1} inzet', [euro(money.net, true), euro(money.staked)])}
                        </span>
                      )}
                    </div>
                    <table>
                      <thead>
                        <tr>
                          <td />
                          <th scope="col">{t('Raak')}</th>
                          <th scope="col">{t('In %')}</th>
                          <th scope="col">{t('Tegenover slot')}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {scores.map((s) => (
                          <tr key={s.side}>
                            <th scope="row">{t(sideNames[s.side])}</th>
                            <td>{`${s.hits}/${s.n}`}</td>
                            <td>{percent(s.hits / s.n)}</td>
                            <td>{s.value === null ? '–' : signedPercent(s.value)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    <p>
                      {t(
                        'Boven nul: je odd stond hoger dan de eerlijke prijs bij de aftrap. Voor Over 1.5 telt de laatste dagprijs van Unibet. Onder ongeveer 100 keuzes zegt dit nog weinig.',
                      )}
                    </p>
                  </section>
                )}
                <section className="panel">
                  <div className="panel-title">
                    <h2>{t('Genoteerd')}</h2>
                    <span>{bets.length}</span>
                  </div>
                  <p>{t('Uitslagen en slotprijzen komen op dinsdag en vrijdag.')}</p>
                  <ul className="beta-matches">
                    {[...bets].reverse().map((bet) => (
                      <BetRow
                        key={bet.id}
                        bet={bet}
                        remove={(id) => void send(`?id=${id}`, { method: 'DELETE' })}
                      />
                    ))}
                  </ul>
                </section>
              </>
            )
          )}
          <TrialCodeLink
            code={code}
            path="/bets"
            about="Je bets staan anoniem onder een code in deze browser."
          />
        </>
      )}
    </div>
  );
}
