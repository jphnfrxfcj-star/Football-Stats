import { useEffect, useState } from 'react';
import { isDemo } from '../api';
import {
  goalScore,
  score,
  verdictScores,
  verdicts,
  type FridayWeek,
  type Judgements,
  type Score,
  type Verdict,
} from '../domain/fridayReport';
import { locale, t, tr } from '../i18n';
import RefreshButton from './RefreshButton';
import { ErrorBox, Loading } from './ui';
import './FridayPage.css';

const names: Record<string, string> = {
  E0: 'Premier League',
  E1: 'Championship',
  E2: 'League One',
  E3: 'League Two',
  SC0: 'Scottish Premiership',
  D1: 'Bundesliga',
  D2: '2. Bundesliga',
  SP1: 'La Liga',
  SP2: 'La Liga 2',
  I1: 'Serie A',
  I2: 'Serie B',
  F1: 'Ligue 1',
  F2: 'Ligue 2',
  N1: 'Eredivisie',
  B1: 'Jupiler Pro League',
  P1: 'Primeira Liga',
  T1: 'Süper Lig',
  G1: 'Super League',
};
const sides: Record<string, string> = {
  H: 'Thuis wint',
  D: 'Gelijkspel',
  A: 'Uit wint',
  '>2.5': 'Meer dan 2,5 goals',
  '<2.5': 'Minder dan 2,5 goals',
};
const labels: Record<Verdict, string> = { ja: 'Ja', twijfel: 'Twijfel', nee: 'Nee' };
const storageKey = 'matchday:proef-code';
const link = /^#proef=([0-9a-f-]{36})$/i;

/** Random code per user; a link with the code connects another device. */
function readCode() {
  const shared = link.exec(window.location.hash)?.[1];
  try {
    if (shared) localStorage.setItem(storageKey, shared);
    const known = localStorage.getItem(storageKey);
    if (known) return known;
    const fresh = crypto.randomUUID();
    localStorage.setItem(storageKey, fresh);
    return fresh;
  } catch {
    return shared ?? null;
  }
}
const percent = (n: number) =>
  n.toLocaleString(locale(), { style: 'percent', maximumFractionDigits: 1 });
const signed = (n: number) =>
  n.toLocaleString(locale(), {
    style: 'percent',
    maximumFractionDigits: 1,
    signDisplay: 'exceptZero',
  });
const price = (n: number) =>
  n.toLocaleString(locale(), { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const moment = (iso: string) =>
  new Date(iso).toLocaleString(locale(), {
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Europe/Brussels',
  });

function Row({ name, s }: { name: string; s: Score }) {
  return (
    <tr>
      <th scope="row">{name}</th>
      <td>{s.settled ? `${s.hits}/${s.settled}` : '–'}</td>
      <td>{s.settled ? percent(s.hits / s.settled) : '–'}</td>
      <td>{s.settled ? percent(s.expected / s.settled) : '–'}</td>
      <td>{s.settled ? signed(s.net / s.settled) : '–'}</td>
    </tr>
  );
}
const outcome = (hit: boolean | null) => (hit === null ? '' : hit ? ' ✓' : ' ✗');

export default function FridayPage() {
  const [weeks, setWeeks] = useState<FridayWeek[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const [code] = useState(readCode);
  const [mine, setMine] = useState<Judgements | null>(null);
  const [saving, setSaving] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (link.test(window.location.hash))
      window.history.replaceState(window.history.state, '', window.location.pathname);
    const timer = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    if (isDemo) return;
    const controller = new AbortController();
    const read = async (url: string, headers?: HeadersInit) => {
      const r = await fetch(url, {
        headers,
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]),
      });
      if (!r.ok) throw Error();
      return r.json();
    };
    setFailed(false);
    read('/.netlify/functions/friday-report')
      .then((data) => {
        if (!Array.isArray(data)) throw Error();
        setWeeks(data);
      })
      .catch(() => !controller.signal.aborted && setFailed(true));
    if (code)
      read('/proef/oordeel', { 'x-proef-code': code })
        .then((data: Judgements) => {
          setMine(data);
          setProblem(null);
        })
        .catch(
          () =>
            !controller.signal.aborted &&
            setProblem('Je oordelen konden niet worden geladen. Werk de pagina bij.'),
        );
    return () => controller.abort();
  }, [retry, code]);

  async function judge(friday: string, id: string, verdict: Verdict | null) {
    if (!code) return;
    setSaving(id);
    setProblem(null);
    try {
      const r = await fetch('/proef/oordeel', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-proef-code': code },
        body: JSON.stringify({ friday, id, verdict }),
        signal: AbortSignal.timeout(15000),
      });
      if (r.status === 409) setProblem('Deze wedstrijd is al begonnen. Je oordeel staat vast.');
      else if (!r.ok) throw Error();
      else setMine(await r.json());
    } catch {
      setProblem('Je oordeel is niet bewaard. Probeer het opnieuw.');
    } finally {
      setSaving(null);
      setNow(Date.now());
    }
  }

  const latest = weeks?.at(-1);
  const list = (latest?.goals ?? []).filter((m) => m.judge);
  const done = list.filter((m) => mine?.[latest!.friday]?.[m.id]).length;
  const groups = [...new Set(list.map((m) => m.league))];
  const picks = weeks?.flatMap((w) => w.prices ?? []) ?? [];
  const values = picks.flatMap((p) => (p.value === null ? [] : [p.value]));
  const formPicks = weeks?.flatMap((w) => (w.goals ?? []).filter((m) => m.pick)) ?? [];

  return (
    <div className="friday-page">
      <div className="page-heading odds-page-heading">
        <div>
          <div className="eyebrow">{t('PROEF ZONDER INZET')}</div>
          <h1>{t('Weekendtest')}</h1>
          <p>{t('Twee modellen en jouw gevoel, elk weekend naast de odds van Unibet.')}</p>
        </div>
        {!isDemo && (
          <RefreshButton
            label="Weekendtest bijwerken"
            loading={!weeks && !failed}
            onClick={() => setRetry((n) => n + 1)}
          />
        )}
      </div>
      {isDemo ? (
        <div className="empty-state">
          <h3>{t('Alleen beschikbaar met echte gegevens')}</h3>
        </div>
      ) : failed ? (
        <ErrorBox
          message={t('De weekendtest kon niet worden geladen.')}
          retry={() => setRetry((n) => n + 1)}
        />
      ) : !weeks ? (
        <Loading />
      ) : (
        <>
          <section className="panel">
            <div className="panel-title">
              <h2>{t('Jouw gevoel · Over 1,5')}</h2>
              {list.length > 0 && <span>{tr('{0} van {1} beoordeeld', [done, list.length])}</span>}
            </div>
            <p>
              {t(
                'Verwacht je minstens twee goals? Kies vóór de aftrap. Beoordeel ook wedstrijden die je niet speelt.',
              )}
            </p>
            {problem && (
              <p className="friday-problem" role="alert">
                {t(problem)}
              </p>
            )}
            {!code ? (
              <p>{t('Je browser bewaart geen gegevens. Beoordelen kan daarom niet.')}</p>
            ) : !list.length ? (
              <strong>{t('De eerste lijst verschijnt vrijdag rond de middag.')}</strong>
            ) : (
              groups.map((league) => (
                <div key={league} className="friday-group">
                  <h3>{names[league]}</h3>
                  <ul>
                    {list
                      .filter((m) => m.league === league)
                      .map((m) => {
                        const started = Date.parse(m.kickoff) <= now;
                        const chosen = mine?.[latest!.friday]?.[m.id]?.v;
                        return (
                          <li key={m.id}>
                            <div className="friday-match">
                              <strong>
                                {m.home} – {m.away}
                              </strong>
                              <small>
                                {moment(m.kickoff)} · {t('odd')} {price(m.odd)}
                                {outcome(m.hit)}
                              </small>
                            </div>
                            <div
                              className="friday-choice"
                              role="group"
                              aria-label={`${m.home} – ${m.away}`}
                            >
                              {verdicts.map((v) => (
                                <button
                                  type="button"
                                  key={v}
                                  aria-pressed={chosen === v}
                                  disabled={started || !mine || saving !== null}
                                  onClick={() =>
                                    judge(latest!.friday, m.id, chosen === v ? null : v)
                                  }
                                >
                                  {t(labels[v])}
                                </button>
                              ))}
                            </div>
                          </li>
                        );
                      })}
                  </ul>
                </div>
              ))
            )}
          </section>

          <section className="panel">
            <div className="panel-title">
              <h2>{t('Slotprijsmodel · odds 2–3')}</h2>
            </div>
            <p>
              {t(
                'Zoekt vrijdagavond odds die volgens het model nog dalen vóór de aftrap. Hoogstens drie per weekend, vaak geen.',
              )}
            </p>
            {!latest?.prices ? (
              <strong>{t('Nog geen registratie voor dit weekend.')}</strong>
            ) : !latest.prices.length ? (
              <strong>{t('Dit weekend geen keuze.')}</strong>
            ) : (
              <ul className="friday-picks">
                {latest.prices.map((p) => (
                  <li key={p.id}>
                    <div>
                      <strong>
                        {p.home} – {p.away}
                      </strong>
                      <small>
                        {names[p.league]} · {moment(p.kickoff)}
                      </small>
                    </div>
                    <div>
                      <strong>
                        {t(sides[p.side])} · {price(p.odd)}
                        {outcome(p.hit)}
                      </strong>
                      <small>{tr('Modelkans {0}', [percent(p.p)])}</small>
                    </div>
                  </li>
                ))}
              </ul>
            )}
            {values.length > 0 && (
              <p>
                {tr('Tegenover de slotprijs: gemiddeld {0} over {1} keuzes. Boven nul is goed.', [
                  signed(values.reduce((a, b) => a + b, 0) / values.length),
                  values.length,
                ])}
              </p>
            )}
          </section>

          <section className="panel">
            <div className="panel-title">
              <h2>{t('Laatste 20 · Over 1,5')}</h2>
            </div>
            <p>
              {t(
                'Kijkt naar de laatste 20 wedstrijden van beide ploegen. Een keuze telt vanaf 3% verwacht voordeel, met een odd van 1,15 tot 1,40.',
              )}
            </p>
            <details>
              <summary>{t('Keuzes van dit weekend (bekijk ze na je eigen oordeel)')}</summary>
              {!latest?.goals ? (
                <p>{t('Nog geen registratie voor dit weekend.')}</p>
              ) : !latest.goals.some((m) => m.pick) ? (
                <p>{t('Dit weekend geen keuze.')}</p>
              ) : (
                <ul className="friday-picks">
                  {latest.goals
                    .filter((m) => m.pick)
                    .map((m) => (
                      <li key={m.id}>
                        <div>
                          <strong>
                            {m.home} – {m.away}
                          </strong>
                          <small>
                            {names[m.league]} · {moment(m.kickoff)}
                          </small>
                        </div>
                        <strong>
                          {price(m.odd)}
                          {outcome(m.hit)}
                        </strong>
                      </li>
                    ))}
                </ul>
              )}
            </details>
          </section>

          <section className="panel">
            <div className="panel-title">
              <h2>{t('Tussenstand')}</h2>
              <span>{tr('{0} weekends', [weeks.length])}</span>
            </div>
            <table>
              <thead>
                <tr>
                  <td />
                  <th scope="col">{t('Raak')}</th>
                  <th scope="col">{t('In %')}</th>
                  <th scope="col">{t('Verwacht')}</th>
                  <th scope="col">{t('Rendement')}</th>
                </tr>
              </thead>
              <tbody>
                <Row
                  name={t('Slotprijs')}
                  s={score(picks.map((p) => ({ odd: p.odd, hit: p.hit, chance: p.p })))}
                />
                <Row name={t('Laatste 20')} s={goalScore(formPicks)} />
                {verdictScores(weeks, mine ?? {}).map(({ v, ...s }) => (
                  <Row key={v} name={tr('Jij: {0}', [t(labels[v]).toLowerCase()])} s={s} />
                ))}
              </tbody>
            </table>
            <p>
              {t(
                'Verwacht is de kans volgens Unibet zonder marge, en bij Slotprijs de modelkans. Uitslagen komen de week erna. Onder ongeveer 150 oordelen zegt dit nog weinig.',
              )}
            </p>
          </section>

          {code && (
            <p className="friday-link">
              {t('Je oordelen staan anoniem onder een code in deze browser.')}{' '}
              <button
                type="button"
                className="text-button"
                onClick={() =>
                  navigator.clipboard
                    .writeText(`${window.location.origin}/weekend#proef=${code}`)
                    .then(() => setCopied(true))
                    .catch(() => setProblem('De link kon niet worden gekopieerd.'))
                }
              >
                {t(copied ? 'Link gekopieerd' : 'Kopieer link voor een ander toestel')}
              </button>
            </p>
          )}
        </>
      )}
    </div>
  );
}
