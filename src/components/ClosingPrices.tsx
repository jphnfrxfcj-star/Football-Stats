import { useEffect, useState } from 'react';
import type { Fixture } from '../domain/models';
import { fairOdd, type BetaMatch } from '../domain/priceBeta';
import { t } from '../i18n';
import { closingList, closingMatch } from '../lib/closing-prices';
import { price, priceOr } from '../lib/format';
import { percent, sideNames } from '../lib/trial-labels';
import InfoSheet from './InfoSheet';
import './ClosingPrices.css';

const markets: Record<string, string> = {
  H: 'home',
  D: 'draw',
  A: 'away',
  '>2.5': 'over25',
  '<2.5': 'under25',
};

/** Shown only when the closing price model covers this match; there is nothing to say otherwise. */
export default function ClosingPrices({
  fixture,
  odd,
}: {
  fixture: Fixture;
  odd: (market: string) => number | null;
}) {
  const [match, setMatch] = useState<BetaMatch | null>(null);
  useEffect(() => {
    setMatch(null);
    if (!fixture.id.startsWith('free-fixture-')) return;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const read = async (attempt: number) => {
      try {
        const { data, busy } = await closingList(controller.signal);
        if (controller.signal.aborted) return;
        const found = data && closingMatch(data.matches, fixture);
        setMatch(found);
        if (!found && busy && attempt < 12) timer = setTimeout(() => void read(attempt + 1), 5000);
      } catch {
        // An extra: without it the match page stays complete.
      }
    };
    void read(0);
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [fixture.id]);
  if (!match) return null;
  return (
    <div className="closing-prices">
      <div className="closing-prices-head">
        <h3>{t('Slotprijs')}</h3>
        <InfoSheet label={t('Hoe lees je de slotprijs?')}>
          <p>
            {t(
              'Nu is de kans volgens de markt, Slot de verwachte kans bij de aftrap. Vanaf is de laagste odd die volgens het model waarde heeft.',
            )}
          </p>
          <p>{t('Bèta: winst is niet bewezen.')}</p>
        </InfoSheet>
      </div>
      <table>
        <thead>
          <tr>
            <th scope="col">{t('Markt')}</th>
            <th scope="col">{t('Nu')}</th>
            <th scope="col">{t('Slot')}</th>
            <th scope="col">{t('Vanaf')}</th>
            <th scope="col">{t('Odd')}</th>
          </tr>
        </thead>
        <tbody>
          {match.outcomes.map((o) => {
            const current = odd(markets[o.side]);
            const from = fairOdd(o);
            return (
              <tr key={o.side} className={current && current > from ? 'positive' : undefined}>
                <th scope="row">{t(sideNames[o.side])}</th>
                <td>{percent(o.now)}</td>
                <td>{percent(o.close)}</td>
                <td>{price(from)}</td>
                <td>{priceOr(current)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
