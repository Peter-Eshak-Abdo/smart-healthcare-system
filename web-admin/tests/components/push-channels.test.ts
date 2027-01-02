import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const apiFetch = vi.hoisted(() => vi.fn());
const getToken = vi.hoisted(() => vi.fn(async () => 'firebase-token-of-this-browser'));
vi.mock('@/lib/api/client', () => ({ apiFetch }));
vi.mock('@/lib/firebase/client', () => ({ getFirebaseBrowserApp: () => ({}) }));
vi.mock('@/lib/env', () => ({ FIREBASE_WEB_CONFIG: { messagingSenderId: '1', appId: '1', projectId: 'smarthealth' } }));
vi.mock('firebase/messaging', () => ({ getMessaging: () => ({}), getToken }));

const KEY = 'BNbxGYNMhEIi9zrneh7mqV4oUanjLUK3m-nYLyB-Dl3TrPw0CAwFfYlMm1a0jj0FwWB4yZ5-OYRDtHXyDlTnKoc';
const SUBSCRIPTION = '11111111-2222-4333-8444-555555555555';
const register = vi.fn();
const unregister = vi.fn(async () => true);
const subscribe = vi.fn(async () => ({ toJSON: () => ({ endpoint: 'https://fcm.googleapis.com/fcm/send/x', keys: { p256dh: 'p', auth: 'a' } }) }));
const registration = { active: {}, installing: null, waiting: null, unregister, getNotifications: async () => [], pushManager: { getSubscription: async () => null, subscribe } };
const linked = () => apiFetch.mock.calls.filter(([path]) => path === '/v1/notifications/push-tokens').map(([, o]) => (o as { body: { token: string } }).body.token);
const server = (config: unknown) => apiFetch.mockImplementation(async (path: string) => {
  if (!path.endsWith('push-config')) return { id: 'x' };
  if (!config) throw new Error('404');
  return config;
});
/** What OneSignal's script does when it loads: it runs whatever waits in `OneSignalDeferred`. */
function oneSignal(works: boolean) {
  const sdk = {
    init: vi.fn(async () => undefined), login: vi.fn(async () => undefined), logout: vi.fn(async () => undefined),
    Notifications: { addEventListener: vi.fn() },
    User: { PushSubscription: { id: SUBSCRIPTION, optedIn: true, optIn: vi.fn(), addEventListener: vi.fn(), removeEventListener: vi.fn() } },
  };
  vi.spyOn(document.head, 'append').mockImplementation((node) => {
    const script = node as HTMLScriptElement;
    queueMicrotask(() => (works ? (window as never as { OneSignalDeferred: Array<(s: unknown) => void> }).OneSignalDeferred.forEach((f) => f(sdk)) : script.onerror?.(new Event('error'))));
  });
  return sdk;
}

describe('one browser, one push service', () => {
  beforeEach(() => {
    vi.resetModules();
    for (const f of [apiFetch, register, subscribe, unregister, getToken]) f.mockClear();
    register.mockResolvedValue(registration);
    vi.stubGlobal('Notification', { permission: 'granted', requestPermission: vi.fn() });
    vi.stubGlobal('PushManager', class {});
    Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: { register, getRegistration: async () => registration } });
    delete (window as { OneSignalDeferred?: unknown }).OneSignalDeferred;
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('uses OneSignal when the server has its keys, with a worker of its own, and lets go of the old link', async () => {
    const sdk = oneSignal(true);
    server({ onesignal: { app_id: 'app', external_id: 'pseudonym' }, vapid_public_key: KEY });
    const { linkPush, unlinkPush } = await import('@/lib/notifications/push');
    expect(await linkPush({ ask: false })).toBe('on');
    expect(linked()).toEqual([`onesignal:${SUBSCRIPTION}`]);
    expect(sdk.login).toHaveBeenCalledWith('pseudonym');
    expect(sdk.init).toHaveBeenCalledWith(expect.objectContaining({ serviceWorkerPath: 'push/onesignal/OneSignalSDKWorker.js', serviceWorkerParam: { scope: '/push/onesignal/' } }));
    expect(unregister).toHaveBeenCalled();
    expect(register).not.toHaveBeenCalled();
    await unlinkPush();
    expect(sdk.logout).toHaveBeenCalled();
  });

  it('a blocker stops OneSignal: our own web push takes over', async () => {
    oneSignal(false);
    server({ onesignal: { app_id: 'app', external_id: 'pseudonym' }, vapid_public_key: KEY });
    const { linkPush } = await import('@/lib/notifications/push');
    expect(await linkPush({ ask: false })).toBe('on');
    expect(JSON.parse(linked()[0]!)).toMatchObject({ endpoint: 'https://fcm.googleapis.com/fcm/send/x', keys: { p256dh: 'p' } });
    expect(register).toHaveBeenCalledWith('/firebase-messaging-sw.js', { scope: '/firebase-cloud-messaging-push-scope' });
    expect(getToken).not.toHaveBeenCalled();
  });

  it('without any keys, and with an older server, Firebase is used as before', async () => {
    for (const config of [{ onesignal: null, vapid_public_key: null }, null]) {
      vi.resetModules();
      apiFetch.mockClear();
      server(config);
      const { linkPush } = await import('@/lib/notifications/push');
      await linkPush({ ask: false });
      expect(linked()).toEqual(['firebase-token-of-this-browser']);
    }
  });
});
