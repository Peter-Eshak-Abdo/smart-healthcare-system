import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import PaymentCallbackPage from '@/app/[locale]/payment/callback/page';
import { GatewayState } from '@/components/pay/GatewayState';
import en from '@/i18n/messages/en.json';

const apiFetch = vi.hoisted(() => vi.fn());
vi.mock('@/lib/api/client', async (original) => ({ ...(await original<object>()), apiFetch }));
const ID = '5f0c6a52-4c5f-4b6e-9d52-0d4c2c5e9a11';
const answer = (state: string) => ({ state, payment_id: ID, reference: 'SHP-1234', amount_egp: 400, is_test: true });
const show = (ui = <PaymentCallbackPage />) =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <NextIntlClientProvider locale="en" messages={en} timeZone="Africa/Cairo">{ui}</NextIntlClientProvider>
    </QueryClientProvider>,
  );

describe('the page after a payment', () => {
  beforeEach(() => apiFetch.mockReset());
  afterEach(cleanup);

  it('passes on what the company signed, and takes it out of the address', async () => {
    window.history.replaceState({}, '', `/en/payment/callback?pid=${ID}&success=true&id=9001&hmac=abc`);
    apiFetch.mockResolvedValue(answer('verified'));
    show();
    const result = await screen.findByTestId('payment-result');
    expect(result.dataset.state).toBe('verified');
    expect(apiFetch).toHaveBeenCalledWith('/v1/public/payments/return', { method: 'POST', body: { payment_id: ID, params: { success: 'true', id: '9001', hmac: 'abc' } } });
    expect(window.location.search).toBe(`?pid=${ID}`);
    expect(screen.getByTestId('open-payment').getAttribute('href')).toBe(`/en/patient/payments/${ID}`);
  });

  it('believes the server and not the address', async () => {
    window.history.replaceState({}, '', `/en/payment/callback?pid=${ID}&success=true`);
    apiFetch.mockResolvedValue(answer('failed'));
    show();
    expect((await screen.findByTestId('payment-result')).textContent).toContain('go on with InstaPay or cash');
    expect(screen.queryByText('Paid and verified')).toBeNull();
  });

  it('while the company thinks, warns against paying twice and can ask again', async () => {
    window.history.replaceState({}, '', `/en/payment/callback?pid=${ID}`);
    apiFetch.mockResolvedValueOnce(answer('pending')).mockResolvedValue(answer('verified'));
    show();
    expect((await screen.findByTestId('payment-result')).textContent).toContain('Do not pay again');
    fireEvent.click(screen.getByTestId('ask-again'));
    await waitFor(() => expect(screen.getByTestId('payment-result').dataset.state).toBe('verified'));
  });

  it('asks nothing without a payment number', async () => {
    window.history.replaceState({}, '', '/en/payment/callback');
    show();
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(apiFetch).not.toHaveBeenCalled();
  });

  it('tells the administrator which settings are missing', () => {
    show(<GatewayState g={{ provider: 'none', is_test: false, enabled: false, channels: [], mode: 'incomplete', missing: ['PAYMOB_HMAC_SECRET'], warnings: [], webhook_url: null }} />);
    expect(screen.getByTestId('gateway-state').textContent).toContain('PAYMOB_HMAC_SECRET');
  });
});
