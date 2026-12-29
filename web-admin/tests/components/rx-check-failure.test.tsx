import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { RxBuilder } from '@/components/prescription/RxBuilder';
import en from '@/i18n/messages/en.json';
import { useRxBuilderStore } from '@/stores/rx-builder.store';

const apiFetch = vi.fn();
vi.mock('@/lib/api/client', () => ({ apiFetch: (...a: unknown[]) => apiFetch(...a) }));
vi.mock('@/lib/firebase/auth', () => ({}));

const answer = (checks_status: string) => ({ checks_status, engine_version: 'v', dataset_version: 'v', alerts: [] });
const sign = () => screen.getByRole('button', { name: en.rx.signAndIssue });

beforeEach(() => {
  apiFetch.mockReset();
  useRxBuilderStore.getState().resetDraft('p1');
  useRxBuilderStore.getState().addItem('p1', {
    client_key: 'i-1', drug_id: 'd1', brand_name: 'Augmentin', generic_name: 'Amoxicillin', strength: '1g',
    dosage_form: 'tablet', is_controlled: false, base_unit: 'tablet', dose: '1 tablet', route: 'oral',
    frequency: 'twice_daily', frequency_interval_hours: null, duration_days: 7, quantity: 14, instructions: '',
    substitution_allowed: true,
  });
});
afterEach(cleanup);

function open() {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <NextIntlClientProvider locale="en" messages={en} timeZone="Africa/Cairo">
        <RxBuilder patientId="p1" encounterId="e1" />
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
}

it('a failed safety check blocks signing, never reads as "no alerts", and can be retried', async () => {
  apiFetch.mockRejectedValueOnce(new Error('500'));
  open();
  await screen.findByTestId('safety-failed');
  expect(screen.queryByText(en.rx.noAlerts)).toBeNull();
  expect(sign()).toHaveProperty('disabled', true);

  apiFetch.mockResolvedValue(answer('complete'));
  fireEvent.click(screen.getByRole('button', { name: en.rx.checkRetry }));
  await screen.findByText(en.rx.noAlerts);
  await waitFor(() => expect(sign()).toHaveProperty('disabled', false));
});

it('an incomplete check says so instead of "no alerts"', async () => {
  apiFetch.mockResolvedValue(answer('partial'));
  open();
  await screen.findByTestId('safety-partial');
  expect(screen.queryByText(en.rx.noAlerts)).toBeNull();
});
