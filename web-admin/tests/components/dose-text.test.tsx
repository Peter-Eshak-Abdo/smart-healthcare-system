import { cleanup, render } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, expect, it } from 'vitest';
import { DoseText } from '@/components/clinical/DoseText';
import ar from '@/i18n/messages/ar.json';
import en from '@/i18n/messages/en.json';

afterEach(cleanup);
const text = (locale: 'ar' | 'en', value: string) =>
  render(
    <NextIntlClientProvider locale={locale} messages={locale === 'ar' ? ar : en}>
      <DoseText value={value} />
    </NextIntlClientProvider>,
  ).container.textContent;

it('says how often in the language of the reader, never as a code', () => {
  expect(text('ar', '500 mg · twice_daily')).toBe('500 mg · مرتين في اليوم');
  cleanup();
  expect(text('en', '500 mg · at_bedtime')).toBe('500 mg · at bedtime');
});

it('leaves free text and a dose without a frequency alone', () => {
  expect(text('ar', 'As prescribed daily')).toBe('As prescribed daily');
  cleanup();
  expect(text('ar', '1 tablet · with food')).toBe('1 tablet · with food');
});
