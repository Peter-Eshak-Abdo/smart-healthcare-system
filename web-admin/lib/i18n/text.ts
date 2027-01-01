'use client';

import { useLocale } from 'next-intl';

/**
 * Text of one part of the screen, both languages side by side. It is downloaded with that part only, and TypeScript
 * refuses a text that exists in one language and not in the other. Words used everywhere are in i18n/messages.
 */
export const defineText = <T extends object>(ar: T, en: T): { ar: T; en: T } => ({ ar, en });
export const useText = <T extends object>(text: { ar: T; en: T }): T => text[useLocale() === 'en' ? 'en' : 'ar'];

export function useLang() {
  const locale = useLocale() === 'en' ? 'en' : 'ar';
  return {
    locale: locale as 'ar' | 'en',
    en: locale === 'en',
    prefix: locale === 'en' ? '/en' : '',
    /** Picks from `{ ar, en }` in data of the API. */
    pick: (v: { ar: string; en: string }) => v[locale as 'ar' | 'en'],
  };
}

/** `1,250.50` with the currency where each language puts it. Digits are the same in both, as on receipts. */
export const money = (egp: number, locale: 'ar' | 'en'): string => {
  const n = egp.toLocaleString('en-US', { minimumFractionDigits: Number.isInteger(egp) ? 0 : 2, maximumFractionDigits: 2 });
  // The invisible marks keep number and currency in reading order, also inside left-to-right number styling.
  return locale === 'en' ? `EGP ${n}` : `\u2067${n} ج.م\u2069`;
};
