import { price } from '../lib/format';
import InfoSheet from './InfoSheet';
import ComboMatchLink from './ComboMatchLink';
import { Star } from 'lucide-react';
import DataNotice from './DataNotice';
import ComboAssessment, { comboPriceLabels, comboComparisonLabels } from './ComboAssessment';
import { tr, t, locale } from '../i18n';
import { comboIdentity, saveProposal, type SavedCombo } from '../domain/combo-history';
import { occurrence } from '../analysis/engine';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { api, isDemo } from '../api';
import { proEstimatesForDays, useModelChoice } from '../lib/model-choice';
import { withProSelections } from '../analysis/pro';
import { comboChance } from '../analysis/combo-assessment';
import { useCombinationSearch } from './useCombinationSearch';
import {
  comboCandidates,
  comboEvidenceOrder,
  anyForm,
  comboRates,
  type MarketsReport,
  type Combination,
} from '../analysis/combinations';
import { SectionTitle, Shimmer } from './ui';
// Only problem sentences of a source message stay in view; the full text is in the details.
function oddsWarning(message?: string) {
  return (message ?? '')
    .split(/(?<=\.)\s+/)
    .filter((sentence) =>
      /niet beschikbaar|konden niet|niet worden opgehaald|tijdelijk/i.test(sentence),
    )
    .join(' ');
}
const shortKickoff = (iso: string) =>
  new Date(iso).toLocaleString(locale(), {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
export default function ComboFinder({
  date,
  navigate,
  onSave,
  onRemove,
  storageError,
  savedCombos,
  compact = false,
}: {
  savedCombos: SavedCombo[];
  onRemove: (id: string) => void;
  storageError: string;
  compact?: boolean;
  onSave: (proposals: SavedCombo[]) => void;
  date: string;
  navigate: (path: string) => void;
}) {
  const [minimumOdd, setMinimumOdd] = useState('2');
  const [maximumOdd, setMaximumOdd] = useState('3');
  const minOdd = compact ? Number(minimumOdd) : 2,
    maxOdd = compact ? Number(maximumOdd) : 3;
  const validTarget =
    Number.isFinite(minOdd) &&
    Number.isFinite(maxOdd) &&
    minOdd >= 2 &&
    maxOdd <= 20 &&
    minOdd <= maxOdd;
  const [assessmentMode, setAssessmentMode] = useState<'review' | 'strict'>('review');
  const priceCheck = compact && assessmentMode === 'strict';
  const [diverse, setDiverse] = useState(compact);
  const [started, setStarted] = useState(false);
  const [source, setSource] = useState<{ report: MarketsReport; now: number; key: string } | null>(
    null,
  );
  const [fetching, setFetching] = useState(false);
  const [error, setError] = useState(''),
    [window, setWindow] = useState(5),
    [minimumRate, setMinimumRate] = useState(100),
    [book, setBook] = useState('Unibet België'),
    [attempt, setAttempt] = useState(0);
  // With Pro chosen, the price check uses Pro for BTTS, Over 1.5 and Over 2.5.
  const model = useModelChoice();
  // Select on the Pro chance instead of the recent form. The demo has no Pro estimates.
  const [selectOn, setSelectOn] = useState<'form' | 'pro'>('form');
  const [minimumPro, setMinimumPro] = useState(70);
  const onPro = compact && !isDemo && selectOn === 'pro';
  const rate = onPro ? anyForm : minimumRate;
  const usePro = onPro || model === 'v2';
  const dataKey = JSON.stringify([date, window, rate, usePro]);
  useEffect(() => {
    if (!started) return;
    const c = new AbortController();
    setFetching(true);
    setError('');
    api
      .markets(date, window, c.signal, 8, rate)
      .then(async (report) => {
        if (!usePro) return report;
        const estimates = await proEstimatesForDays(date, 8);
        if (onPro && !estimates) throw new Error('Pro is tijdelijk niet beschikbaar.');
        return withProSelections(report, estimates);
      })
      .then((report) => {
        if (!c.signal.aborted) setSource({ report, now: Date.now(), key: dataKey });
      })
      .catch((e) => {
        if (!c.signal.aborted) setError(e.message);
      })
      .finally(() => {
        if (!c.signal.aborted) setFetching(false);
      });
    return () => c.abort();
  }, [date, window, attempt, rate, started, dataKey, usePro, onPro]);
  const incoming = source?.key === dataKey ? source : null;
  const incomingCutoff = isDemo ? Date.parse(`${date}T00:00:00Z`) : (incoming?.now ?? 0);
  const settingsKey = JSON.stringify([
    dataKey,
    book,
    compact,
    diverse,
    minOdd,
    maxOdd,
    priceCheck,
    onPro && minimumPro,
  ]);
  const qualifying = useMemo(
    () =>
      (incoming?.report.selections ?? []).filter(
        (s) => !onPro || (s.model?.proProbability ?? 0) >= minimumPro,
      ),
    [incoming, onPro, minimumPro],
  );
  const searchRequest = useMemo(
    () =>
      incoming && validTarget
        ? {
            selections: qualifying,
            bookmaker: book,
            now: incomingCutoff,
            maxLegs: 8,
            options: {
              requirePriceCheck: priceCheck,
              rankByAssessment: compact,
              // With Pro chosen, proposals with the best Pro edge come first.
              rankByChance: usePro && !onPro,
              rankByProbability: onPro,
              limit: compact ? 9 : 3,
              diverse,
              // The homepage has no choice here: three proposals should be three different ones.
              spread: diverse || !compact,
              minOdd,
              maxOdd,
            },
          }
        : null,
    [
      incoming,
      validTarget,
      book,
      incomingCutoff,
      compact,
      diverse,
      minOdd,
      maxOdd,
      priceCheck,
      qualifying,
      usePro,
      onPro,
    ],
  );
  const search = useCombinationSearch(searchRequest);
  const [snapshot, setSnapshot] = useState<{
    key: string;
    report: MarketsReport;
    now: number;
    combos: Combination[];
  } | null>(null);
  useEffect(() => {
    if (incoming && searchRequest && !search.searching && !search.error) {
      setSnapshot({
        key: settingsKey,
        report: { ...incoming.report, selections: qualifying },
        now: incoming.now,
        combos: search.combos,
      });
    }
  }, [
    incoming,
    qualifying,
    searchRequest,
    search.searching,
    search.error,
    search.combos,
    settingsKey,
  ]);
  // Publish data, assessment time and worker results together; retain only matching settings.
  const visible = snapshot?.key === settingsKey && validTarget ? snapshot : null;
  const report = visible?.report ?? null;
  const now = visible?.now ?? 0;
  const cutoff = isDemo ? Date.parse(`${date}T00:00:00Z`) : now;
  const combos = visible?.combos ?? [];
  const searchError = search.error;
  const busy = fetching || search.searching;
  const books = [
    ...new Set([
      'Unibet België',
      book,
      ...((incoming?.report ?? report)?.fixtures.flatMap((f) => f.quotes.map((q) => q.bookmaker)) ??
        []),
    ]),
  ];
  const [saveError, setSaveError] = useState('');
  const savedIds = new Set(savedCombos.map((combo) => combo.id));
  const eligible = report?.selections.filter((s) => Date.parse(s.fixture.kickoff) > cutoff) ?? [];
  const historyBlocked =
    !!report?.fixtures.length && report.blockedFixtures === report.fixtures.length;
  const candidates = comboCandidates(eligible, book, cutoff, maxOdd);
  const priced = new Set(candidates.map((c) => c.selection.fixture.id)).size;
  const approved = candidates.filter((c) => c.assessment.status === 'passes');
  const approvedFixtures = new Set(approved.map((c) => c.selection.fixture.id)).size;
  const rejected = candidates.filter((c) => c.assessment.status !== 'passes');
  const visibleCandidates = (priceCheck ? approved : candidates).slice().sort((a, b) => {
    const x = comboEvidenceOrder([a], cutoff),
      y = comboEvidenceOrder([b], cutoff);
    return x.worst - y.worst || y.margin - x.margin || 0;
  });
  const end = new Date(Date.parse(date) + 7 * 86400000).toISOString().slice(0, 10);
  return (
    <section
      className={`combo-finder${compact ? ' combo-finder-compact' : ''}`}
      aria-label={t(compact ? 'Combivoorstellen zoeken' : 'Combi x2 tot x3')}
    >
      <SectionTitle
        eyebrow={t('VERSCHILLENDE WEDSTRIJDEN · ÉÉN BOOKMAKER')}
        title={t(compact ? 'Stel je combi samen' : 'Combi x2–x3')}
        aside={
          <span className="combo-target">
            {t('Doelodd ')}
            {t(validTarget ? `${price(minOdd)}–${price(maxOdd)}` : 'instellen')}
          </span>
        }
      />
      <InfoSheet className="combo-explainer" label={t('Hoe worden voorstellen gekozen?')}>
        {compact && (
          <p className="section-intro">
            {t(
              onPro
                ? 'Wedstrijden gekozen op hun Pro-kans. De combi’s met de hoogste kans staan bovenaan; een voorstel is geen bettingadvies.'
                : priceCheck
                  ? 'Experimentele margefilter actief. Alleen selecties met voldoende data en ruime marge bij beide modellen doen mee. Geen bewezen voordeel.'
                  : 'Alle passende historische selecties blijven beschikbaar, met de modelbeoordeling erbij. Voorstellen met gunstigere modelsignalen komen eerst; een voorstel is geen bettingadvies.',
            )}
          </p>
        )}
        <p className="section-intro">
          {t('Van ')}
          {t(date)}
          {t(' t/m ')}
          {t(end)}
          {t(
            '. We combineren 2 tot 8 verschillende wedstrijden uit acht competities: de grote vijf, België, Nederland en Portugal. Elke ploeg komt maximaal één keer in een combi voor. Iedere selectie kwam voor in minstens ',
          )}
          {t(minimumRate)}
          {t('% van de laatste ')}
          {t(window)}
          {t(' competitieduels van elk team. Elke selectie heeft een odd van minimaal 1,10.')}
        </p>
        {compact && !isDemo && (
          <p className="section-intro">
            {t(
              'Kies je bij ‘Selecteer op’ voor Pro-kans, dan telt niet de vorm maar de kans die Pro per wedstrijd geeft. Dat kan voor Over 1,5, Over 2,5 en beide ploegen scoren. De combi’s met de hoogste kans staan dan bovenaan. Meer keuze is geen bewezen voordeel.',
            )}
          </p>
        )}
        <p className="section-intro">
          {t(
            'De kans op de hele combi vermenigvuldigt de modelkansen van de selecties; het zijn verschillende wedstrijden. Met Pro gekozen telt Pro voor BTTS, Over 1,5 en Over 2,5, anders Basis (de laagste van gewogen en goalsmodel). Ligt die kans onder wat de combi-odd nodig heeft, dan verwacht het model op termijn verlies. Een reeks in de laatste duels is zwakker bewijs dan het model.',
          )}
        </p>
        {compact && (
          <p className="spotlight-note">
            {t(
              'Tot 9 voorstellen. Met meer variatie staat een wedstrijd in hoogstens een derde van de voorstellen, zolang er genoeg wedstrijden zijn, en krijgen verschillende markten voorrang. De historische drempel blijft gelijk; variatie is geen hogere winstkans.',
            )}
          </p>
        )}
        {compact && (
          <p className="spotlight-note">
            {t(
              'Je kunt doelodds tussen 2 en 20 kiezen en de historische drempel verlagen tot 50%. Dit percentage geldt per selectie en per team; het is niet de slaagkans van je volledige combi.',
            )}
          </p>
        )}
        {compact && (
          <p className="spotlight-note">
            {t(
              'De uitgebreide beoordeling vergelijkt recente vorm, thuis/uit, H2H en twee ongekalibreerde modellen met de odd. De beoordeling rangschikt voorstellen; zij verandert je historische eisen niet. Onbekende of verlopen prijzen krijgen geen actueel modelvoordeel.',
            )}
          </p>
        )}
        {priceCheck && (
          <p className="spotlight-note">
            {t(
              'Experimentele margefilter: minstens 20 waargenomen duels per ploeg en 5 per thuis-/uitreeks, recente feedprijzen en beide modellen minstens 5 procentpunten boven break-even. Deze grens is niet als winstgevende strategie gevalideerd en kan nul voorstellen opleveren.',
            )}
          </p>
        )}
      </InfoSheet>
      {!validTarget && (
        <p role="alert">
          {t(
            'Kies een minimum en maximum tussen 2 en 20. Het maximum moet minstens gelijk zijn aan het minimum.',
          )}
        </p>
      )}
      {!compact && (
        <p className="spotlight-note">
          {t(
            'Eenvoudige combi x2–3 op basis van je historische eisen en beschikbare odds. Historie is geen voorspelde winstkans; de uitgebreide prijsbeoordeling staat op de combipagina.',
          )}
        </p>
      )}
      <div className="market-controls">
        {compact && !isDemo && (
          <Segments
            label="Selecteer op"
            value={selectOn}
            options={[
              { value: 'form', label: 'Laatste duels' },
              { value: 'pro', label: 'Pro-kans' },
            ]}
            onChange={setSelectOn}
          />
        )}
        {onPro ? (
          <Segments
            label="Minimale Pro-kans"
            value={minimumPro}
            options={[50, 60, 70, 75, 80].map((n) => ({ value: n, label: `${n}%` }))}
            onChange={setMinimumPro}
          />
        ) : (
          <>
            <label>
              {t('Historische reeks')}{' '}
              <select
                aria-label={t('Combi historie')}
                value={window}
                onChange={(e) => {
                  setWindow(Number(e.target.value));
                }}
              >
                {[5, 10, 20].map((n) => (
                  <option value={n} key={n}>
                    {t('Laatste ')}
                    {t(n)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {t('Minimaal per team')}{' '}
              <select
                aria-label={t('Combi minimumfrequentie')}
                value={minimumRate}
                onChange={(e) => {
                  setMinimumRate(Number(e.target.value));
                }}
              >
                {(compact ? [...comboRates].reverse() : [100, 90, 80]).map((n) => (
                  <option key={n} value={n}>
                    {t(`${n}%`)}
                  </option>
                ))}
              </select>
            </label>
          </>
        )}
        {compact && (
          <>
            <label>
              {t('Minimale doelodd')}{' '}
              <input
                aria-label={t('Minimale doelodd')}
                type="number"
                min="2"
                max="20"
                step="0.1"
                value={minimumOdd}
                onChange={(e) => setMinimumOdd(e.target.value)}
              />
            </label>
            <label>
              {t('Maximale doelodd')}{' '}
              <input
                aria-label={t('Maximale doelodd')}
                type="number"
                min="2"
                max="20"
                step="0.1"
                value={maximumOdd}
                onChange={(e) => setMaximumOdd(e.target.value)}
              />
            </label>
          </>
        )}
        {compact && (
          <label>
            {t('Rangschikking')}{' '}
            <select
              aria-label={t('Combi rangschikking')}
              value={diverse ? 'variety' : 'target'}
              onChange={(e) => setDiverse(e.target.value === 'variety')}
            >
              <option value="variety">{t('Meer variatie')}</option>
              <option value="target">{t('Dichtst bij het midden')}</option>
            </select>
          </label>
        )}
        <label>
          {t('Bookmaker')}{' '}
          <select
            aria-label={t('Combiboekmaker')}
            value={book}
            onChange={(e) => setBook(e.target.value)}
          >
            {books.map((b) => (
              <option key={b} value={b}>
                {t(b)}
              </option>
            ))}
          </select>
        </label>
        {compact && (
          <label className="combo-assessment-control">
            {t('Beoordeling')}
            <select
              aria-label={t('Beoordeling combi')}
              value={assessmentMode}
              onChange={(e) => setAssessmentMode(e.target.value as 'review' | 'strict')}
            >
              <option value="review">{t('Toon voorstellen met beoordeling')}</option>
              <option value="strict">{t('Alleen ruime modelmarge (experimenteel)')}</option>
            </select>
          </label>
        )}
        <button
          className="secondary-button"
          disabled={!validTarget || busy}
          aria-busy={busy}
          onClick={() => {
            setStarted(true);
            setAttempt(attempt + 1);
          }}
        >
          {t(started ? 'Combi zoeken / verversen' : 'Doe een voorstel')}
        </button>
      </div>
      {started && (error || searchError) && (
        <p role="alert">
          {t(error || searchError)} {t('Probeer opnieuw met ‘Combi zoeken / verversen’.')}
          {report && <> {t('De eerder geladen gegevens blijven zichtbaar.')}</>}
        </p>
      )}
      {report && busy && <p role="status">{t('Bijwerken…')}</p>}
      {!started ? (
        <p className="spotlight-note">
          {t(
            'Kies je voorkeuren en klik op ‘Doe een voorstel’. De combianalyse wordt pas dan geladen.',
          )}
        </p>
      ) : !report ? (
        error || searchError || !validTarget ? null : (
          <ComboCardsSkeleton />
        )
      ) : (
        <>
          {/* One summary line; the details sit behind the info button. Warnings stay visible. */}
          <div className="combo-summary">
            <span className="combo-summary-text">
              <span>
                {tr('Momentopname van {0}', [
                  new Date(now).toLocaleString(locale(), {
                    weekday: 'short',
                    day: 'numeric',
                    month: 'short',
                    hour: '2-digit',
                    minute: '2-digit',
                  }),
                ])}
              </span>
              {' · '}
              {tr('{0} wedstrijden onderzocht', [
                report.fixtures.filter((f) => Date.parse(f.fixture.kickoff) > cutoff).length,
              ])}
              {' · '}
              {t(book)}
            </span>
            <InfoSheet
              className="combo-summary-info"
              label={t('Details')}
              title={t('Over deze voorstellen')}
            >
              <p>
                {t(
                  'Voorstellen en beoordelingen worden niet automatisch bijgewerkt. Gebruik ‘Combi zoeken / verversen’ voor een nieuwe controle.',
                )}
              </p>
              <p>
                {t(report.fixtures.filter((f) => Date.parse(f.fixture.kickoff) > cutoff).length)}
                {t(' komende wedstrijden onderzocht · ')}
                {t(eligible.length)}
                {onPro ? (
                  tr(' selecties met minstens {0}% Pro-kans · ', [minimumPro])
                ) : (
                  <>
                    {t(' selecties met minstens ')}
                    {t(minimumRate)}
                    {t('% historie · ')}
                  </>
                )}
                {t(priced)}
                {t(' wedstrijden met passende prijzen bij ')}
                {t(book)}
                {'.'}
              </p>
              {compact && candidates.length > 0 && (
                <div className="combo-diagnostics">
                  <p>
                    {tr(
                      '{0} selecties met bruikbare odds · {1} voldoen aan de experimentele margefilter',
                      [candidates.length, approved.length],
                    )}
                  </p>
                  <ul>
                    {Object.entries(comboComparisonLabels).map(([comparison, label]) => {
                      const count = candidates.filter(
                        (c) => c.assessment.comparison === comparison,
                      ).length;
                      return count ? (
                        <li key={comparison}>
                          {count} · {t(label)}
                        </li>
                      ) : null;
                    })}
                  </ul>
                </div>
              )}
              {report.odds.message && <p>{t(report.odds.message)}</p>}
              {!!combos.length && (
                <p>
                  {t(
                    'Klik op het sterretje om een combi te bewaren. Alleen je favorieten worden bijgehouden.',
                  )}
                </p>
              )}
            </InfoSheet>
          </div>
          <DataNotice items={report.availability ?? []} />
          {oddsWarning(report.odds.message) && (
            <p className="combo-warning" role="status">
              {t(oddsWarning(report.odds.message))}
            </p>
          )}
          {priceCheck && rejected.length > 0 && (
            <details className="combo-rejections">
              <summary>
                {tr('{0} selecties uitgesloten door de prijscontrole', [rejected.length])}
              </summary>
              <p>
                {t(
                  'Deze selecties halen je historische eis, maar niet de experimentele margefilter. De gewone uitgebreide beoordeling toont ze met hun beperkingen; hogere doelodds versoepelen de filter niet.',
                )}
              </p>
              <ul>
                {Object.entries(comboPriceLabels)
                  .filter(([status]) => status !== 'passes')
                  .map(([status, label]) => {
                    const count = rejected.filter((r) => r.assessment.status === status).length;
                    return count ? (
                      <li key={status}>
                        {t(label)} {count}
                      </li>
                    ) : null;
                  })}
              </ul>
              {rejected.slice(0, 6).map(({ selection, quote }) => (
                <article key={selection.id}>
                  <ComboMatchLink fixture={selection.fixture} navigate={navigate} />
                  <p>
                    {t(selection.label)} · {price(quote.decimal)}
                  </p>
                  <ComboAssessment selection={selection} quote={quote} now={cutoff} />
                </article>
              ))}
              {rejected.length > 6 && (
                <p>{t('Hierboven staan de eerste zes uitgesloten selecties.')}</p>
              )}
            </details>
          )}
          {(saveError || storageError) && <p role="alert">{t(saveError || storageError)}</p>}
          {combos.length ? (
            <div className="combo-grid">
              {combos.map((combo, i) => (
                <article className="combo-card" key={i}>
                  <div className="combo-heading">
                    <strong>
                      {t('Combi ')}
                      {t(i + 1)}
                      {' · '}
                      {t(combo.legs.length)}
                      {t(' wedstrijden')}
                    </strong>
                    <button
                      type="button"
                      className="combo-favorite"
                      aria-pressed={savedIds.has(comboIdentity(combo))}
                      aria-label={t(
                        isDemo
                          ? 'Favorieten niet beschikbaar in demo'
                          : savedIds.has(comboIdentity(combo))
                            ? 'Verwijderen uit favorieten'
                            : 'Toevoegen aan favorieten',
                      )}
                      title={t(
                        isDemo
                          ? 'Favorieten niet beschikbaar in demo'
                          : savedIds.has(comboIdentity(combo))
                            ? 'Verwijderen uit favorieten'
                            : 'Toevoegen aan favorieten',
                      )}
                      disabled={isDemo}
                      onClick={() => {
                        setSaveError('');
                        if (savedIds.has(comboIdentity(combo))) {
                          onRemove(comboIdentity(combo));
                          return;
                        }
                        const saved = saveProposal(
                          combo,
                          window,
                          rate,
                          Date.now(),
                          onPro ? minimumPro : undefined,
                        );
                        if (!saved) {
                          setSaveError(
                            'Deze combi kan niet meer worden bewaard. Vraag nieuwe voorstellen op.',
                          );
                          return;
                        }
                        onSave([saved]);
                      }}
                    >
                      <Star size={20} aria-hidden="true" />
                    </button>
                    <span className="combo-total">
                      {t('×')}
                      {t(price(combo.decimal))}
                    </span>
                  </div>
                  <p className="combo-calc">
                    {t(combo.bookmaker)}
                    {' ·'} {t(combo.legs.map((l) => price(l.quote.decimal)).join(' × '))}
                    {' ='} {t(price(combo.decimal))}
                  </p>
                  <ComboChance combo={combo} />
                  {compact && (
                    <p
                      className="combo-model-summary"
                      data-signal={comboEvidenceOrder(combo.legs, cutoff).worst}
                    >
                      {t(
                        [
                          'Alle selecties: beide modellen boven break-even. Geen bewezen voordeel.',
                          'Bevat selecties waarbij de modellen elkaar tegenspreken.',
                          'Bevat selecties waarbij beide modellen onder break-even liggen.',
                          'Bevat selecties waarvan de prijs niet betrouwbaar beoordeeld kan worden.',
                        ][comboEvidenceOrder(combo.legs, cutoff).worst],
                      )}
                    </p>
                  )}
                  {compact && (
                    <ul className="compact-combo-legs">
                      {combo.legs.map(({ selection: s, quote: q }) => (
                        <li key={s.id}>
                          <span className="leg-market">{t(s.label)}</span>
                          <b className="leg-odd">{t(price(q.decimal))}</b>
                          <span className="leg-meta">
                            <ComboMatchLink fixture={s.fixture} navigate={navigate} />
                            <small>{t(shortKickoff(s.fixture.kickoff))}</small>
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                  <Evidence
                    compact={compact}
                    title={tr('Combi {0} · historie en onderbouwing', [i + 1])}
                  >
                    <ol className="combo-evidence-list">
                      {combo.legs.map(({ selection: s, quote: q }) => (
                        <li key={s.id} className="finder-leg">
                          <div className="finder-leg-title">
                            <ComboMatchLink fixture={s.fixture} navigate={navigate} />
                            <span>
                              {t(s.label)} · <b>{t(price(q.decimal))}</b>
                            </span>
                          </div>
                          <small className="finder-leg-meta">
                            {t(shortKickoff(s.fixture.kickoff))}
                            {' ·'} {t(s.fixture.league.name)}
                          </small>
                          {/* History per team as a small bar: hits out of the chosen window. */}
                          <div className="finder-leg-history" aria-label={t('Historie')}>
                            {[
                              { team: s.fixture.home, side: t('thuis'), rows: s.homeEvidence },
                              { team: s.fixture.away, side: t('uit'), rows: s.awayEvidence },
                            ].map(({ team, side, rows }) => {
                              const hits = rows.filter(
                                (f) => occurrence(f, team.id, s.market) === true,
                              ).length;
                              return (
                                <span key={team.id}>
                                  <small>
                                    {t(team.shortName || team.name)} · {side}
                                  </small>
                                  <b>
                                    {t(hits)}
                                    {'/'}
                                    {t(window)}
                                  </b>
                                  <i aria-hidden="true">
                                    <i style={{ width: `${(hits / window) * 100}%` }} />
                                  </i>
                                </span>
                              );
                            })}
                          </div>
                          <small className="finder-leg-meta">
                            {t('Prijswijziging')}{' '}
                            {t(q.updatedAt ? shortKickoff(q.updatedAt) : 'onbekend')}
                          </small>
                          {compact && <ComboAssessment selection={s} quote={q} now={cutoff} />}
                          <details>
                            <summary>
                              {t('Bekijk de ')}
                              {t(window)}
                              {'+'}
                              {t(window)}
                              {t(' onderliggende duels')}
                            </summary>
                            {[
                              { team: s.fixture.home, rows: s.homeEvidence },
                              { team: s.fixture.away, rows: s.awayEvidence },
                            ].map(({ team, rows }) => (
                              <div key={team.id}>
                                <strong>{t(team.name)}</strong>
                                <ul>
                                  {rows.map((f) => (
                                    <li key={f.id}>
                                      {t(f.kickoff.slice(0, 10))}
                                      {' · '}
                                      {t(f.home.name)} {t(f.homeGoals)}
                                      {'–'}
                                      {t(f.awayGoals)} {t(f.away.name)}
                                      {t(
                                        s.market.startsWith('firstHalf') &&
                                          tr(' (rust {0}–{1})', [f.halfHomeGoals, f.halfAwayGoals]),
                                      )}
                                    </li>
                                  ))}
                                </ul>
                              </div>
                            ))}
                          </details>
                        </li>
                      ))}
                    </ol>
                  </Evidence>
                </article>
              ))}
            </div>
          ) : (
            <div className="spotlight-placeholder">
              <strong>
                {historyBlocked ? (
                  t('Combi’s wachten op volledige historie.')
                ) : (
                  <>
                    {t('Geen passende combi bij ')}
                    {t(book)}
                    {t(' in deze periode.')}
                  </>
                )}
              </strong>
              {priceCheck && (
                <p>
                  {tr(
                    'Verschillende wedstrijden die de margefilter halen: {0}. Voor een combi zijn minstens twee passende wedstrijden zonder terugkerende ploegen nodig.',
                    [approvedFixtures],
                  )}
                </p>
              )}
              {historyBlocked ? (
                <p>
                  {t(
                    'Ververs zodra de historie weer beschikbaar is. Een lagere drempel of andere bookmaker herstelt ontbrekende gegevens niet.',
                  )}
                </p>
              ) : (
                <p>
                  {t(
                    (priceCheck ? approvedFixtures : priced) < 2
                      ? 'Voor een combi zijn minimaal twee verschillende wedstrijden met passende odds nodig.'
                      : tr(
                          'Geen voorstel gevonden binnen {0}–{1} met maximaal acht wedstrijden zonder terugkerende ploegen. De zoekruimte is begrensd om de berekening snel te houden.',
                          [price(minOdd), price(maxOdd)],
                        ),
                  )}{' '}
                  {onPro ? (
                    t('Probeer een lagere Pro-kans, een andere bookmaker of een andere startdatum.')
                  ) : (
                    <>
                      {t('Probeer een andere bookmaker of startdatum. Met de ingestelde ')}
                      {t(minimumRate)}
                      {t('%-eis verzinnen we geen prijzen.')}
                    </>
                  )}
                </p>
              )}
              {!historyBlocked && !onPro && minimumRate === 100 && (
                <button
                  className="secondary-button"
                  onClick={() => {
                    setMinimumRate(80);
                  }}
                >
                  {t('Zoek met minstens 80% historie')}
                </button>
              )}
            </div>
          )}
          {compact && visibleCandidates.length > 0 && (
            <details className="combo-candidates" open={combos.length === 0 ? true : undefined}>
              <summary>
                {tr('Bekijk {0} beschikbare selecties', [visibleCandidates.length])}
              </summary>
              <p>
                {t(
                  'Losse selecties binnen je instellingen. Een selectie is geen combi; de beoordeling is geen bewezen voordeel.',
                )}
              </p>
              {visibleCandidates.slice(0, 12).map(({ selection, quote }) => (
                <article key={selection.id}>
                  <ComboMatchLink fixture={selection.fixture} navigate={navigate} />
                  <p>
                    {t(selection.label)} · {price(quote.decimal)}
                  </p>
                  <ComboAssessment selection={selection} quote={quote} now={cutoff} />
                </article>
              ))}
              {visibleCandidates.length > 12 && (
                <p>{t('De eerste twaalf selecties worden getoond.')}</p>
              )}
            </details>
          )}
          <p className="spotlight-note">
            {t('Bron: ')}
            {t(report.odds.source)}
            {t(' · opgehaald')} {t(new Date(report.odds.fetchedAt).toLocaleString(locale()))}
            {t(
              '. Prijzen zijn indicatief; controleer de actuele combiprijs bij de bookmaker. Historische frequentie is geen voorspelde winstkans. Onderlinge duels kunnen in beide reeksen voorkomen.',
            )}{' '}
            {t(isDemo && 'Demo: fictieve historie, geen bookmakerprijzen.')}
          </p>
        </>
      )}
    </section>
  );
}

/** Per-leg history and reasoning: behind an ⓘ sheet in the compact finder, inline otherwise. */
function Evidence({
  compact,
  title,
  children,
}: {
  compact: boolean;
  title: string;
  children: ReactNode;
}) {
  if (!compact) return <div className="combo-evidence">{children}</div>;
  return (
    <InfoSheet
      label={t('Historie en onderbouwing')}
      title={title}
      className="combo-evidence-trigger"
    >
      {children}
    </InfoSheet>
  );
}

/** A choice with a few short options, all visible, as in the match analysis. */
function Segments<T extends string | number>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
}) {
  return (
    <div className="combo-segments" role="group" aria-label={t(label)}>
      <span aria-hidden="true">{t(label)}</span>
      <div className="segmented">
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            className={o.value === value ? 'active' : undefined}
            aria-pressed={o.value === value}
            onClick={() => onChange(o.value)}
          >
            {t(o.label)}
          </button>
        ))}
      </div>
    </div>
  );
}

/** Two proposal cards in their final shape while the combinations are searched. */
function ComboCardsSkeleton() {
  return (
    <div className="combo-grid" role="status" aria-label={t('Voorstellen zoeken…')}>
      {[0, 1].map((card) => (
        <article className="combo-card skeleton-card" key={card} aria-hidden="true">
          <div className="combo-heading">
            <strong>
              <Shimmer text="Combi 1 · 3 wedstrijden" />
            </strong>
            <span className="combo-total">
              <Shimmer text="×0.00" />
            </span>
          </div>
          <p className="combo-calc">
            <Shimmer text="Unibet België · 0.00 × 0.00 × 0.00 = 0.00" />
          </p>
          <ol className="combo-legs-skeleton">
            {[0, 1, 2].map((leg) => (
              <li key={leg}>
                <Shimmer className="shimmer-block" text="Chelsea – Aston Villa · Over 2.5" />
              </li>
            ))}
          </ol>
        </article>
      ))}
    </div>
  );
}

/** The model chance that the whole combination hits, next to what its odd needs. */
function ComboChance({ combo }: { combo: Combination }) {
  const chance = comboChance(combo.legs, combo.decimal);
  if (!chance) return <p className="combo-chance">{t('Kans op de hele combi: onbekend.')}</p>;
  const percent = (p: number) => `${p.toFixed(p < 10 ? 1 : 0)}%`;
  const above = chance.probability > chance.breakEven;
  return (
    <p className="combo-chance" data-verdict={above ? 'above' : 'below'}>
      <span>
        {t('Kans op de hele combi')} <b>{t(percent(chance.probability))}</b>{' '}
        <small>
          {t(
            chance.source === 'pro'
              ? '(Pro)'
              : chance.source === 'basis'
                ? '(Basis)'
                : '(Pro en Basis)',
          )}
        </small>
      </span>
      <span>
        {tr('Nodig bij ×{0}: {1} · eerlijke odd {2}', [
          price(combo.decimal),
          percent(chance.breakEven),
          price(chance.fairOdd),
        ])}
      </span>
    </p>
  );
}
