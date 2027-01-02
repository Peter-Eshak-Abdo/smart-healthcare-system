import type { NotificationDto } from '@smarthealth/contracts';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BackupPanel } from '@/components/admin/BackupPanel';
import { HealthMonitor } from '@/components/admin/HealthMonitor';
import { campaignToast, NotificationBell } from '@/components/notifications/NotificationBell';
import { ApiRequestError } from '@/lib/api/errors';
import ar from '@/i18n/messages/ar.json';
import en from '@/i18n/messages/en.json';

const apiFetch = vi.fn();
const apiFetchBlob = vi.fn();
const push = vi.fn();
const reauth = vi.fn();
const linkPush = vi.fn();
let permission = 'off';
vi.mock('@/lib/api/client', () => ({
  apiFetch: (...a: unknown[]) => apiFetch(...a),
  apiFetchBlob: (...a: unknown[]) => apiFetchBlob(...a),
}));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }));
vi.mock('@/lib/auth/reauthenticate', () => ({ reauthenticateWithPassword: (p: string) => reauth(p) }));
vi.mock('@/lib/notifications/push', () => ({
  pushState: () => permission,
  linkPush: (o: { ask: boolean }) => linkPush(o),
}));

const note = (id: string, over: Partial<NotificationDto> = {}): NotificationDto => ({
  id,
  template: 'rx_issued',
  title: { ar: 'روشتة جديدة', en: 'New prescription' },
  body: { ar: 'افتح سمارت هيلث', en: 'Open SmartHealth to see it.' },
  route: { web: '/patient/prescriptions', mobile: '/p/history' },
  urgent: false,
  read_at: null,
  created_at: '2026-12-30T10:00:00.000Z',
  ...over,
});

let client: QueryClient;
function show(ui: ReactNode, locale: 'ar' | 'en' = 'en') {
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <NextIntlClientProvider locale={locale} messages={locale === 'en' ? en : ar} timeZone="Africa/Cairo">
      <QueryClientProvider client={client}>{ui}</QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

let inbox: NotificationDto[];
const unread = () => inbox.filter((n) => !n.read_at).length;
beforeEach(() => {
  permission = 'off';
  inbox = [note('n1')];
  for (const f of [apiFetch, apiFetchBlob, push, reauth, linkPush]) f.mockReset();
  linkPush.mockResolvedValue('off');
  apiFetch.mockImplementation(async (path: string, opts?: { body?: { ids?: string[] } }) => {
    if (path === '/v1/notifications/unread-count') return { unread_count: unread() };
    if (path === '/v1/notifications') return { data: inbox, unread_count: unread() };
    if (path === '/v1/notifications/read') {
      inbox = inbox.map((n) => (!opts?.body?.ids || opts.body.ids.includes(n.id) ? { ...n, read_at: n.created_at } : n));
      return { unread_count: unread() };
    }
    throw new Error(`unexpected ${path}`);
  });
});
afterEach(cleanup);

describe('notification bell', () => {
  it('counts, opens the page of a notification in the current language and marks it as read', async () => {
    show(<NotificationBell />);
    expect((await screen.findByTestId('notification-badge')).textContent).toBe('1');
    fireEvent.click(screen.getByTestId('notification-bell'));
    fireEvent.click(await screen.findByText('New prescription'));
    expect(push).toHaveBeenCalledWith('/en/patient/prescriptions');
    await waitFor(() => expect(screen.queryByTestId('notification-badge')).toBeNull());
  });

  it('shows a toast for a new message, but not for the old ones at sign-in', async () => {
    show(<NotificationBell />, 'ar');
    await screen.findByTestId('notification-badge');
    expect(screen.queryByTestId('notification-toast')).toBeNull();
    inbox = [note('n2', { urgent: true, title: { ar: 'تنبيه أمان', en: 'Security alert' } }), ...inbox];
    await act(() => client.invalidateQueries({ queryKey: ['notifications', 'unread'] }));
    const toast = await screen.findByRole('alert');
    expect(within(toast).getByText('تنبيه أمان')).toBeTruthy();
  });

  it('shows a campaign of the Firebase console, which the inbox does not have', async () => {
    const worker = Object.assign(new EventTarget(), { startMessages: () => undefined });
    Object.defineProperty(navigator, 'serviceWorker', { value: worker, configurable: true });
    try {
      show(<NotificationBell />);
      await screen.findByTestId('notification-badge');
      const arrives = (data: object) =>
        act(() => void worker.dispatchEvent(new MessageEvent('message', { data: { isFirebaseMessaging: true, notification: { title: 'Flu season', body: 'Ask us' }, data } })));
      arrives({ notification_id: 'n1' });
      expect(screen.queryByText('Flu season')).toBeNull();
      arrives({ route_web: '/patient/appointments' });
      fireEvent.click(screen.getByText('Flu season'));
      expect(push).toHaveBeenCalledWith('/en/patient/appointments');
      expect(screen.queryByTestId('notification-toast')).toBeNull();
    } finally {
      cleanup(); // while the bell can still stop listening
      Reflect.deleteProperty(navigator, 'serviceWorker');
    }
  });

  it('never follows a campaign to another site', () => {
    const go = (route_web: string) => campaignToast({ notification: { title: 'x' }, data: { route_web } })?.route.web;
    expect([go('https://evil.example'), go('//evil.example'), go('/\\evil.example'), go('/patient')]).toEqual(['/', '/', '/', '/patient']);
  });

  it('asks for permission only after a tap, and explains a blocked browser', async () => {
    show(<NotificationBell />);
    await screen.findByTestId('notification-badge');
    expect(linkPush.mock.calls).toEqual([[{ ask: false }]]);
    fireEvent.click(screen.getByTestId('notification-bell'));
    linkPush.mockResolvedValue('blocked');
    fireEvent.click(screen.getByTestId('enable-push'));
    expect(await screen.findByText(en.notifications.blocked)).toBeTruthy();
    expect(linkPush).toHaveBeenLastCalledWith({ ask: true });
  });
});

const COMPONENTS = Object.keys(en.system.component);
const health = (over: object = {}) => ({
  state: 'degraded',
  checked_at: '2026-12-30T10:00:00.000Z',
  version: '1.0.0',
  commit: 'abcdef1234',
  uptime_sec: 93_784,
  memory_mb: 180,
  components: COMPONENTS.map((name) => ({ name, state: 'ok', latency_ms: 12, detail: null, value: 1 })),
  database_reads: { today: 1234, saved_today: 5678, daily_limit: 50_000 },
  ai: {
    keys: [
      { key: 'AIza...aaaa', state: 'ready', reason: null, retry_at: null },
      { key: 'AIza...bbbb', state: 'cooling_down', reason: 'per_day', retry_at: '2026-12-31T08:00:00.000Z' },
    ],
    backup_provider: true,
    calls: { gemini: 4 },
    last_success_at: null,
  },
  ...over,
});

describe('system page', () => {
  it('names every state in words in both languages', async () => {
    const details = Object.keys(en.system.detail).filter((d) => d !== 'none');
    for (const locale of ['en', 'ar'] as const) {
      const t = (locale === 'en' ? en : ar).system;
      apiFetch.mockResolvedValue(
        health({ components: COMPONENTS.map((name, i) => ({ name, state: 'degraded', latency_ms: 1, value: null, detail: details[i % details.length] })) }),
      );
      show(<HealthMonitor />, locale);
      expect((await screen.findByTestId('health-overall')).textContent).toBe(t.overall.degraded);
      expect(screen.getAllByText(t.state.degraded)).toHaveLength(COMPONENTS.length);
      expect(screen.getByText('AIza...bbbb')).toBeTruthy();
      expect(screen.getByText('1d 2h 3m')).toBeTruthy();
      expect(document.body.textContent).not.toMatch(/system\./); // a missing translation shows its key
      cleanup();
    }
  });

  const backup = {
    id: 'b1', status: 'completed', scope: 'clinical', trigger: 'scheduled', started_at: '2026-12-30T01:00:00.000Z',
    finished_at: '2026-12-30T01:00:09.000Z', duration_ms: 9000, size_bytes: 126_976, raw_bytes: 600_000, document_count: 918,
    account_count: 22, collections: {}, sha256: 'x', verified_at: '2026-12-30T01:00:09.000Z', error: null,
  };
  const policy = { interval_hours: 24, keep_daily: 7, keep_weekly: 4, keep_monthly: 3, rpo_hours: 24, rto_minutes: 30 };

  it('asks for the password again before patient data leaves the server', async () => {
    apiFetch.mockResolvedValue({ data: [backup], policy });
    URL.createObjectURL = vi.fn(() => 'blob:x');
    URL.revokeObjectURL = vi.fn();
    apiFetchBlob
      .mockRejectedValueOnce(new ApiRequestError(403, { code: 'AUTH_STEP_UP_REQUIRED' }))
      .mockResolvedValue({ blob: new Blob(['x']), filename: 'smarthealth.shbk' });
    show(<BackupPanel />);
    fireEvent.click(await screen.findByText('Download'));
    const field = await screen.findByLabelText(en.system.backup.passwordAgain);

    reauth.mockRejectedValueOnce(new Error('wrong'));
    fireEvent.change(field, { target: { value: 'nope' } });
    fireEvent.click(screen.getByText('Confirm and download'));
    expect(await screen.findByText(en.system.backup.wrongPassword)).toBeTruthy();
    expect(apiFetchBlob).toHaveBeenCalledTimes(1);

    reauth.mockResolvedValue(undefined);
    fireEvent.click(screen.getByText('Confirm and download'));
    await waitFor(() => expect(URL.createObjectURL).toHaveBeenCalled());
    await waitFor(() => expect(screen.queryByLabelText(en.system.backup.passwordAgain)).toBeNull());
  });

  it('says clearly when a backup cannot be read', async () => {
    apiFetch.mockImplementation(async (path: string) =>
      path.endsWith('/verify') ? { ok: false, checksum_ok: false, document_count: 0, account_count: 0, duration_ms: 1, error: 'backup_checksum_mismatch' } : { data: [backup], policy },
    );
    show(<BackupPanel />);
    fireEvent.click(await screen.findByText('Test'));
    expect((await screen.findByTestId('backup-message')).textContent).toBe(en.system.backup.damaged);
  });
});
