import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import messages from '@/i18n/messages/en.json';

const kept = new Map<string, { at: number; value: unknown }>();
vi.mock('@/lib/offline/vault', () => ({
  load: async (name: string) => kept.get(name) ?? null,
  save: async (name: string, value: unknown) => void kept.set(name, { at: 1_700_000_000_000, value }),
}));
vi.mock('@/lib/firebase/client', () => ({ getFirebaseIdToken: async () => 'token' }));

const { apiFetch } = await import('@/lib/api/client');
const { checkNow, reportCall } = await import('@/lib/net/status');
const { NetworkBanner } = await import('@/components/net/NetworkBanner');
const { OnlineGuard } = await import('@/components/net/OnlineGuard');
const { WidgetBoundary } = await import('@/components/common/WidgetBoundary');
const { flushDoses, queueDose, queuedDoses } = await import('@/lib/offline/dose-queue');
const { default: LocaleError } = await import('@/app/[locale]/error');

const CARD = '/v1/patients/me/critical-info';
const connection = (on: boolean) => vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(on);
const quota = () => Response.json({ status: 503, code: 'AI_SERVICE_UNAVAILABLE', detail: 'database_quota_exceeded' }, { status: 503 });
afterEach(cleanup);
const show = (ui: React.ReactNode) =>
  render(<NextIntlClientProvider locale="en" messages={messages} timeZone="Africa/Cairo">{ui}</NextIntlClientProvider>);

beforeEach(() => {
  kept.clear();
  connection(true);
  reportCall('ok');
});
afterEach(() => vi.unstubAllGlobals());

describe('saved copies', () => {
  it('shows the last copy with a banner when the daily database limit is reached', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ blood: 'O+' })));
    await apiFetch(CARD);
    const down = vi.fn(async () => quota());
    vi.stubGlobal('fetch', down);
    show(<NetworkBanner />);
    await act(async () => expect(await apiFetch(CARD)).toEqual({ blood: 'O+' }));
    expect(down).toHaveBeenCalledTimes(1); // the limit does not pass in a second: no point in asking again
    expect(screen.getByTestId('network-banner').textContent).toContain('Showing saved medical snapshot');
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ blood: 'O+' })));
    await act(async () => void (await apiFetch(CARD)));
    expect(screen.queryByTestId('network-banner')).toBeNull();
  });
  it('tries a passing fault again and never hides a real refusal behind a copy', async () => {
    let n = 0;
    vi.stubGlobal('fetch', vi.fn(async () => (++n < 2 ? new Response('', { status: 502 }) : Response.json({ ok: 1 }))));
    expect(await apiFetch('/v1/other')).toEqual({ ok: 1 });
    kept.set(CARD, { at: 1, value: 'old' });
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ status: 403, code: 'FORBIDDEN' }, { status: 403 })));
    await expect(apiFetch(CARD)).rejects.toMatchObject({ status: 403 });
  });
});

describe('changes without a connection', () => {
  const save = () => apiFetch('/v1/appointments', { method: 'POST', body: {} });
  it('opens the window, waits for the connection, and then sends the change once', async () => {
    connection(false);
    const fetchMock = vi.fn(async () => Response.json({ booked: true }));
    vi.stubGlobal('fetch', fetchMock);
    await checkNow();
    show(<OnlineGuard />);
    let answer: Promise<unknown>;
    act(() => void (answer = save()));
    expect((await screen.findByTestId('online-guard')).textContent).toContain('This action requires an internet connection to sync with the medical network. Your offline chatbot and saved medical card remain available.');
    fireEvent.click(screen.getByTestId('guard-retry'));
    await waitFor(() => expect((screen.getByTestId('guard-retry') as HTMLButtonElement).disabled).toBe(true));
    expect(fetchMock).not.toHaveBeenCalled();
    connection(true);
    await act(async () => void (await checkNow()));
    await expect(answer!).resolves.toEqual({ booked: true });
    expect(fetchMock.mock.calls.filter((c) => String((c as unknown[])[0]).endsWith('/v1/appointments'))).toHaveLength(1);
    expect(screen.queryByTestId('online-guard')).toBeNull();
  });
  it('can be left', async () => {
    connection(false);
    await checkNow();
    show(<OnlineGuard />);
    let answer: Promise<unknown>;
    act(() => void (answer = save().catch((e: unknown) => e)));
    fireEvent.click(await screen.findByTestId('guard-cancel'));
    expect(await answer!).toMatchObject({ code: 'OFFLINE' });
  });
  it('keeps "taken" until it can be sent, the newest answer only', async () => {
    const dose = { schedule_id: 's', due_at: '2027-01-01T07:00:00.000Z' };
    await queueDose({ ...dose, status: 'taken' });
    await queueDose({ ...dose, status: 'skipped' });
    expect(await flushDoses(async () => Promise.reject(new TypeError('no connection')))).toBe(0);
    const send = vi.fn(async () => undefined);
    expect(await flushDoses(send)).toBe(1);
    expect(send).toHaveBeenCalledWith({ ...dose, status: 'skipped' });
    expect(await queuedDoses()).toEqual([]);
  });
});

describe('when a part of the page breaks', () => {
  it('keeps the rest of the page and brings the part back', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    let broken = true;
    const Chart = () => {
      if (broken) throw new Error('no WebGL');
      return <p>chart</p>;
    };
    show(<><p>record</p><WidgetBoundary><Chart /></WidgetBoundary></>);
    expect(screen.getByText('record')).toBeTruthy();
    const stopped = screen.getByTestId('widget-stopped');
    broken = false;
    fireEvent.click(stopped.querySelector('button')!);
    expect(screen.getByText('chart')).toBeTruthy();
  });
  it('the error page offers again, offline mode and home', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const retry = vi.fn();
    show(<LocaleError error={new Error('x')} retry={retry} />);
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(retry).toHaveBeenCalled();
    expect(screen.getByTestId('use-offline').getAttribute('href')).toBe('/en/offline');
    expect(screen.getByRole('link', { name: 'Home page' }).getAttribute('href')).toBe('/en');
  });
});
