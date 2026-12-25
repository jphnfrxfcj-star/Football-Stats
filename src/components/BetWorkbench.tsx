import { price, decimal } from '../lib/format';
import type { BetSide } from '../domain/bets';
import { fixtureDivision } from '../domain/competitions';
import { addToDraft } from '../lib/bet-draft';
import ClosingPrices from './ClosingPrices';
import InfoSheet from './InfoSheet';
import { tr, t, locale } from '../i18n';
import { useEffect, useState } from 'react';
import type { AnalysisResponse } from '../api';
import { isProMarket, type ModelProbability } from '../analysis/pro';
import { Shimmer } from './ui';
import type { OddsSnapshot } from '../domain/spotlight';
import {
  pricedMarkets,
  selectionEvidence,
  priceAssessment,
  type PricedMarket,
} from '../analysis/bet-evidence';
const noteSides: Record<PricedMarket, BetSide> = {
  home: 'H',
  draw: 'D',
  away: 'A',
  over05: '>0.5',
  over15: '>1.5',
  over25: '>2.5',
  over35: '>3.5',
  under25: '<2.5',
  btts: 'BTTS',
};
export default function BetWorkbench({
  response,
  probabilities,
  waiting,
  mixed,
  odds,
  navigate,
}: {
  response: AnalysisResponse;
  probabilities: ModelProbability[];
  waiting: boolean;
  mixed: boolean;
  odds: OddsSnapshot | null;
  navigate: (path: string) => void;
}) {
  const [chosenBook, setBook] = useState<string | null>(null),
    [window, setWindow] = useState(10),
    [picked, setPicked] = useState<PricedMarket[]>([]),
    [builderPrice, setBuilderPrice] = useState(''),
    [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(t);
  }, []);
  const data = response.data,
    demo = data.source === 'demo';
  const active =
    demo ||
    (data.fixture.status === 'scheduled' &&
      data.fixture.kickoffKnown !== false &&
      Date.parse(data.fixture.kickoff) > now);
  const availableBooks = [...new Set(odds?.quotes.map((q) => q.bookmaker) ?? [])];
  const books = availableBooks.length ? availableBooks : ['Unibet België'];
  const book =
    chosenBook && books.includes(chosenBook)
      ? chosenBook
      : books.includes('Unibet België')
        ? 'Unibet België'
        : books[0];
  useEffect(() => {
    setPicked([]);
    setBuilderPrice('');
  }, [book, data.fixture.id]);
  const joint = selectionEvidence(data, picked, window);
  const total = priceAssessment(Number(builderPrice.replace(',', '.')), null);
  function toggle(m: PricedMarket) {
    setBuilderPrice('');
    setPicked(picked.includes(m) ? picked.filter((p) => p !== m) : [...picked, m]);
  }
  const rows = (Object.entries(pricedMarkets) as [PricedMarket, string][]).map(([key, label]) => {
    const quote = active
      ? odds?.quotes.find((q) => q.bookmaker === book && q.market === key)
      : undefined;
    const decimal = quote?.decimal ?? NaN;
    const loading = waiting && isProMarket(key);
    const probability = loading ? undefined : probabilities.find((p) => p.key === key);
    const reliable = probability?.source === 'pro' || probability?.confidence !== 'Onvoldoende';
    const assessment = active
      ? priceAssessment(decimal, reliable ? (probability?.value ?? null) : null)
      : null;
    const evidence = selectionEvidence(data, [key], window);
    const conflict =
      !picked.includes(key) &&
      ((['home', 'draw', 'away'].includes(key) &&
        picked.some((p) => ['home', 'draw', 'away'].includes(p))) ||
        (key === 'under25' && picked.some((p) => ['over25', 'over35'].includes(p))) ||
        (['over25', 'over35'].includes(key) && picked.includes('under25')));
    return { key, label, quote, loading, probability, assessment, evidence, conflict };
  });
  return (
    <div className="bet-workbench" aria-label={t('Odds versus statistiek')}>
      <h3>{t('Odds versus statistiek')}</h3>
      <p className="section-intro">
        {t(
          'Begin bij de aangeboden prijs. Vergelijk de impliciete kans met het model en bekijk wat er in recente wedstrijden gebeurde.',
        )}
      </p>
      {odds && !availableBooks.includes('Unibet België') && (
        <p className="odds-availability" role="status">
          {t(
            availableBooks.length
              ? tr(
                  'Geen Unibet-prijzen beschikbaar voor deze wedstrijd. Je bekijkt de prijzen van {0}.',
                  [book],
                )
              : 'Voor deze wedstrijd zijn momenteel geen bookmakerprijzen beschikbaar. De historische analyse blijft beschikbaar.',
          )}
        </p>
      )}
      <div className="market-controls">
        <label>
          {t('Bookmaker')}{' '}
          <select
            aria-label={t('Analysebookmaker')}
            value={book}
            onChange={(e) => {
              setBook(e.target.value);
              setPicked([]);
              setBuilderPrice('');
            }}
          >
            {books.map((b) => (
              <option key={b} value={b}>
                {t(b)}
              </option>
            ))}
          </select>
        </label>
        <label>
          {t('Historie')}{' '}
          <select
            aria-label={t('Oddsanalyse historie')}
            value={window}
            onChange={(e) => setWindow(Number(e.target.value))}
          >
            {[5, 10, 20].map((n) => (
              <option key={n} value={n}>
                {t('Laatste ')}
                {t(n)}
              </option>
            ))}
          </select>
        </label>
        <a
          className="text-button"
          href="https://nl.unibetsports.be/betting"
          target="_blank"
          rel="noreferrer"
        >
          {t('Open Unibet België')}
        </a>
      </div>
      {!active && (
        <p className="spotlight-placeholder">
          {t('De pre-matchvergelijking is gesloten voor deze wedstrijd.')}
        </p>
      )}
      {demo && (
        <p className="spotlight-note">{t('Demo: fictieve historie, geen Unibet-prijzen.')}</p>
      )}
      <InfoSheet className="odds-reading-guide" label={t('Hoe lees je odds en statistieken?')}>
        <p className="spotlight-note">
          {t(
            'De kans volgt je keuze Basis of Pro. Pro geldt voor Over 1.5, Over 2.5 en beide teams scoren; bij de andere markten zie je Basis.',
          )}
        </p>
        <p className="spotlight-note">
          {t(
            'Impliciete kans = 100 / odd, inclusief bookmakeropslag. Modelverschil is een ongekalibreerde schatting in procentpunten, geen bewezen voordeel. Historie telt beschikbare competitieduels ongeacht thuis/uit; bij 1X2 telt de eigen ploeg vanuit haar rol in deze wedstrijd (bij ‘thuis wint’: thuisploeg wint, uitploeg verliest). Het model gebruikt zijn eigen gewogen vensters.',
          )}
        </p>
      </InfoSheet>
      <div className="market-list" aria-label={t('Markten')}>
        <div className="market-list-head" aria-hidden="true">
          <span>{t('Markt')}</span>
          {/* As on the odds page: the heading names the model, an exception names itself. */}
          <span>{t(mixed ? 'Pro' : 'Basis')}</span>
          <span className="market-item-wide">{t('Impliciet')}</span>
          <span className="market-item-wide">{t('Verschil')}</span>
          <span>{t('Historie')}</span>
          <span>{t('Odd')}</span>
        </div>
        {rows.map(({ key, label, quote, loading, probability, assessment, evidence, conflict }) => (
          <details key={key} className={`market-item${picked.includes(key) ? ' picked' : ''}`}>
            <summary>
              <span className="market-item-name">{t(label)}</span>
              <strong className="market-item-model">
                {loading ? (
                  <Shimmer text="00%" />
                ) : (
                  t(probability?.value != null ? `${probability.value.toFixed(0)}%` : '—')
                )}
                {mixed && probability?.source === 'basis' && probability.value !== null && (
                  <small>{t('Basis')}</small>
                )}
              </strong>
              <span className="market-item-wide">
                {t(assessment ? `${decimal(assessment.implied)}%` : '—')}
              </span>
              <span className="market-item-wide">
                {t(
                  assessment?.gap != null
                    ? `${assessment.gap > 0 ? '+' : ''}${decimal(assessment.gap)} pp`
                    : '—',
                )}
              </span>
              <span className="market-item-history">
                {t(evidence.map((e) => e.frequency.percentage?.toFixed(0) ?? '—').join('/'))}
              </span>
              <span className={`market-item-odd${quote ? '' : ' missing'}`}>
                {t(quote ? price(quote.decimal) : '—')}
              </span>
            </summary>
            <div className="market-item-body">
              <dl>
                <div>
                  <dt>{t(tr('{0} odd', [book]))}</dt>
                  <dd>
                    {t(quote ? price(quote.decimal) : 'Geen prijs')}
                    <small>
                      {t(
                        quote
                          ? quote.observedAt &&
                            Date.now() - Date.parse(quote.observedAt) > 15 * 60000
                            ? tr('Eerder opgehaald {0} · controleer de prijs', [
                                new Date(quote.observedAt).toLocaleString(locale()),
                              ])
                            : quote.updatedAt
                              ? tr('Bijgewerkt {0}', [
                                  new Date(quote.updatedAt).toLocaleString(locale()),
                                ])
                              : 'Momentopname · tijdstip onbekend'
                          : 'Niet aangeboden in deze feed',
                      )}
                    </small>
                  </dd>
                </div>
                <div>
                  <dt>
                    {t(
                      probability?.value == null
                        ? 'Model'
                        : probability.source === 'pro'
                          ? 'Pro'
                          : 'Basis',
                    )}
                  </dt>
                  <dd>
                    {t(
                      probability?.value !== null && probability?.value !== undefined
                        ? `${decimal(probability.value)}%`
                        : 'Geen model',
                    )}
                    {probability?.value != null && probability.source === 'basis' && (
                      <small>{t(probability.confidence)}</small>
                    )}
                  </dd>
                </div>
                <div>
                  <dt>{t('Impliciet')}</dt>
                  <dd>{t(assessment ? `${decimal(assessment.implied)}%` : '—')}</dd>
                </div>
                <div>
                  <dt>{t('Verschil')}</dt>
                  <dd>
                    {t(
                      assessment?.gap != null
                        ? `${assessment.gap > 0 ? '+' : ''}${decimal(assessment.gap)} pp`
                        : '—',
                    )}
                  </dd>
                </div>
              </dl>
              {evidence.map((e) => (
                <details key={e.team.id} className="market-item-evidence">
                  <summary>
                    {t(e.team.name)}
                    {': '}
                    {t(e.frequency.successes)}
                    {'/'}
                    {t(e.frequency.total)}
                    {' · '}
                    {t(e.frequency.percentage?.toFixed(0) ?? '—')}
                    {'%'}
                  </summary>
                  <ul>
                    {e.rows.map((f, i) => (
                      <li key={f.id}>
                        {t(f.kickoff.slice(0, 10))}
                        {' · '}
                        {t(f.home.name)} {t(f.homeGoals ?? '?')}
                        {'–'}
                        {t(f.awayGoals ?? '?')} {t(f.away.name)}
                        {' ·'} {t(e.values[i] === null ? 'onbekend' : e.values[i] ? 'ja' : 'nee')}
                      </li>
                    ))}
                  </ul>
                </details>
              ))}
              <button
                className="secondary-button"
                disabled={!active || conflict || (!picked.includes(key) && picked.length >= 6)}
                aria-pressed={picked.includes(key)}
                onClick={() => toggle(key)}
              >
                {t(picked.includes(key) ? 'Verwijderen uit builder' : 'Toevoegen aan builder')}
              </button>{' '}
              {active && data.fixture.id.startsWith('free-fixture-') && (
                <button
                  className="secondary-button"
                  onClick={() => {
                    addToDraft({
                      league: fixtureDivision(data.fixture),
                      home: data.fixture.home.name,
                      away: data.fixture.away.name,
                      kickoff: data.fixture.kickoff,
                      side: noteSides[key],
                      odd: quote?.decimal ?? null,
                    });
                    navigate('/bets');
                  }}
                >
                  {t('Noteer als bet')}
                </button>
              )}
            </div>
          </details>
        ))}
        <p className="market-list-note">
          {t('Historie: thuisploeg/uitploeg in % · open een markt voor details')}
        </p>
      </div>
      {active && !demo && (
        <ClosingPrices
          fixture={data.fixture}
          odd={(market) =>
            odds?.quotes.find((q) => q.bookmaker === book && q.market === market)?.decimal ?? null
          }
        />
      )}
      <div className="combo-card builder-slip" aria-label={t('Betbuilder concept')}>
        <h3>
          {t('Betbuilder · ')}
          {t(book)}
        </h3>
        <p>
          {t(
            'Selecteer twee tot zes markten uit deze wedstrijd. Dit is een concept; beschikbaarheid en de gecombineerde prijs bevestig je bij de bookmaker.',
          )}
        </p>
        {picked.length ? (
          <ul>
            {picked.map((m) => (
              <li key={m}>
                {t(pricedMarkets[m])}{' '}
                <button className="text-button" onClick={() => toggle(m)}>
                  {t('Verwijder ')}
                  {t(pricedMarkets[m])}
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p>{t('Nog geen selecties toegevoegd.')}</p>
        )}
        {picked.length >= 2 && (
          <>
            <p>{t('Alle gekozen voorwaarden tegelijk in de historie:')}</p>
            {joint.map((e) => (
              <p key={e.team.id}>
                {t(e.team.name)}
                {': '}
                {t(e.frequency.successes)}
                {'/'}
                {t(e.frequency.total)}
                {' ('}
                {t(e.frequency.percentage?.toFixed(0) ?? '—')}
                {'%) · '}
                {t(e.frequency.total)}
                {'/'}
                {t(window)}
                {t(' met bekende data')}
              </p>
            ))}
            <p className="spotlight-note">
              {t(
                'Dit is gezamenlijke historische frequentie, geen gecombineerde modelkans. Overlappende markten zijn afhankelijk; losse odds worden niet vermenigvuldigd.',
              )}
            </p>
            <details className="builder-price-details">
              <summary>{t('Bookmakerprijs toevoegen (optioneel)')}</summary>
              <label className="manual-price">
                {t('Gecombineerde bookmakerodd')}{' '}
                <input
                  aria-label={t('Gecombineerde bookmakerodd')}
                  inputMode="decimal"
                  maxLength={8}
                  placeholder={t('Prijs uit betbuilder')}
                  value={builderPrice}
                  disabled={!active}
                  onChange={(e) => setBuilderPrice(e.target.value)}
                />
              </label>
            </details>
            {total && active ? (
              <p>
                <strong>
                  {t('Totale odd ')}
                  {t(price(Number(builderPrice.replace(',', '.'))))}
                </strong>
                {t(' · impliciete kans ')}
                {t(decimal(total.implied))}
                {t('% · handmatig ingevoerd')}
              </p>
            ) : (
              <p>{t('Gecombineerde prijs nog niet bevestigd.')}</p>
            )}
          </>
        )}
      </div>
    </div>
  );
}
