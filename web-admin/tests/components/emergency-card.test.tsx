import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import messages from '@/i18n/messages/en.json';

const kept = new Map<string, { at: number; value: unknown }>();
let token: string | undefined = 'token';
vi.mock('@/lib/offline/vault', () => ({
  load: async (name: string) => kept.get(name) ?? null,
  save: async (name: string, value: unknown) => void kept.set(name, { at: Date.now(), value }),
}));
vi.mock('@/lib/firebase/client', () => ({ getFirebaseIdToken: async () => token }));
vi.mock('qrcode', () => ({ default: { toDataURL: async (text: string) => `data:image/png,${encodeURIComponent(text)}` } }));

const { default: EmergencyCardPage } = await import('@/app/[locale]/emergency-card/page');
const { CallHelper, hasDialler } = await import('@/components/common/CallHelper');
const { checkNow, reportCall } = await import('@/lib/net/status');

const CARD = {
  card_jws: 'SHEC1.x', qr_payload: 'SHEC1.x', expires_at: '2027-02-01T00:00:00.000Z', offline_text: 'BLOOD O+',
  snapshot: {
    full_name: 'Mona', national_id: '29005200112345', mrn: 'SH-1', blood_type: 'O+', allergies: [{ name: { ar: 'بنسلين', en: 'Penicillins' }, severity: 'severe' }],
    conditions: [], medications: ['Concor 5 mg'], contacts: [{ name: 'Ali', phone: '+201000000000' }], updated_at: '2027-01-02T00:00:00.000Z',
  },
};
const connection = (on: boolean) => vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(on);
const show = (ui: React.ReactNode) => render(<NextIntlClientProvider locale="en" messages={messages} timeZone="Africa/Cairo">{ui}</NextIntlClientProvider>);

beforeEach(() => {
  kept.clear();
  token = 'token';
  connection(true);
  reportCall('ok');
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('the emergency card page', () => {
  it('online: shows the newest card, with both codes, and saves it on the device', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Response.json(CARD)));
    show(<EmergencyCardPage />);
    expect(await screen.findByText('Mona')).toBeTruthy();
    expect(screen.getByText('29005200112345')).toBeTruthy();
    expect(screen.getByText(/Penicillins · Dangerous/)).toBeTruthy();
    expect((await screen.findByTestId('qr-offline')).getAttribute('src')).toContain('BLOOD%20O%2B');
    expect(screen.getByTestId('call-123').getAttribute('href')).toBe('tel:123');
    expect((kept.get('emergency-card')?.value as typeof CARD).snapshot.full_name).toBe('Mona');
  });

  it('offline: shows the saved card and asks the network for nothing', async () => {
    kept.set('emergency-card', { at: Date.now(), value: CARD });
    connection(false);
    await checkNow();
    const net = vi.fn();
    vi.stubGlobal('fetch', net);
    show(<EmergencyCardPage />);
    expect(await screen.findByText('Mona')).toBeTruthy();
    expect(screen.getByTestId('card-state').textContent).toContain('No internet');
    expect(net).not.toHaveBeenCalled();
  });

  it('signed out without a card: explains it and leads to sign-in, then back here', async () => {
    token = undefined;
    show(<EmergencyCardPage />);
    const link = await screen.findByText('Sign in and open my card');
    expect(link.getAttribute('href')).toBe('/en/login?role=patient&next=%2Fen%2Femergency-card');
  });

  it('a server fault keeps the saved card on the screen', async () => {
    kept.set('emergency-card', { at: Date.now(), value: CARD });
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ status: 403, code: 'RBAC_FORBIDDEN' }, { status: 403 })));
    show(<EmergencyCardPage />);
    await waitFor(() => expect(screen.getByTestId('card-state').textContent).toContain('Saved on this device'));
    expect(screen.getByText('Mona')).toBeTruthy();
  });
});

describe('a phone link on a computer', () => {
  it('stays a real tel: link, and shows the number with a button to copy it and the family', async () => {
    kept.set('emergency-card', { at: Date.now(), value: CARD });
    const write = vi.fn(async () => undefined);
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: write } });
    show(<><a href="tel:123">call</a><CallHelper /></>);
    let stopped = true;
    window.addEventListener('click', (e) => { stopped = e.defaultPrevented; e.preventDefault(); }, { once: true });
    fireEvent.click(screen.getByText('call'));
    expect(stopped).toBe(false);
    expect(screen.getByTestId('call-helper').textContent).toContain('123');
    await act(async () => void fireEvent.click(screen.getByTestId('call-copy')));
    expect(write).toHaveBeenCalledWith('123');
    expect((await screen.findByText(/Ali/)).closest('a')?.getAttribute('href')).toBe('tel:+201000000000');
  });

  it('knows which devices dial by themselves', () => {
    expect(hasDialler({ userAgent: 'Mozilla/5.0 (Linux; Android 16) Mobile', maxTouchPoints: 5 })).toBe(true);
    expect(hasDialler({ userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X)', maxTouchPoints: 5 })).toBe(true); // iPad
    expect(hasDialler({ userAgent: 'Mozilla/5.0 (Windows NT 10.0)', maxTouchPoints: 10 })).toBe(false);
  });
});
