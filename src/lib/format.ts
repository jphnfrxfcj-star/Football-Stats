import { locale } from '../i18n';

/** One notation for figures: a decimal comma in Dutch, a point in English. */
export const decimal = (n: number, digits = 1) =>
  n.toLocaleString(locale(), {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
    useGrouping: false,
  });
export const price = (n: number) => decimal(n, 2);
export const priceOr = (n: number | null | undefined) => (n == null ? '—' : price(n));
