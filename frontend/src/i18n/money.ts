import type { Currency, Locale } from '@/api/types';
import { intlLocales } from './index';
// Fixed teaching examples: foreign currency units for 1 BYN. These are not live quotes.
export const demoRates: Readonly<Record<Currency, number>> = {
  BYN: 1,
  USD: 0.3,
  EUR: 0.28,
  RUB: 30,
};

export function formatMoney(amountBYN: number, currency: Currency, locale: Locale) {
  return new Intl.NumberFormat(intlLocales[locale], {
    style: 'currency',
    currency,
    currencyDisplay: 'code',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amountBYN * demoRates[currency]);
}
