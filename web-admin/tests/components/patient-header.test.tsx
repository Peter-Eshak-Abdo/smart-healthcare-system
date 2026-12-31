import { cleanup, render } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, expect, it } from 'vitest';
import { PatientHeader } from '@/components/patient/PatientHeader';
import ar from '@/i18n/messages/ar.json';
import en from '@/i18n/messages/en.json';

afterEach(cleanup);
const header = (locale: 'ar' | 'en', value: 'unknown' | 'O+') =>
  render(
    <NextIntlClientProvider locale={locale} messages={locale === 'ar' ? ar : en}>
      <PatientHeader
        summary={{
          patient: { id: 'p1', mrn: 'SH-AAAA1111', full_name: 'نور محمد', age: 36, sex: 'female' },
          critical: {
            blood_type: { value, source: 'patient_reported', verified_at: null },
            allergies: [],
            chronic_conditions: [],
            current_medications: [],
            updated_at: '2026-12-31T10:00:00.000Z',
          },
          recent_encounters: [],
          active_prescriptions: [],
          restricted_record_count: 0,
          grant: { id: 'g1', scope: 'read_write', expires_at: '2027-01-30T10:00:00.000Z' },
        } as unknown as Parameters<typeof PatientHeader>[0]['summary']}
      />
    </NextIntlClientProvider>,
  ).container.textContent;

it('says in words that the blood type is not known, and who reported it only when it is', () => {
  const unknown = header('ar', 'unknown');
  expect(unknown).toContain('مش معروفة');
  expect(unknown).not.toMatch(/unknown|بلاغ ذاتي/);
  cleanup();
  expect(header('ar', 'O+')).toMatch(/O\+.*بلاغ ذاتي/);
});
