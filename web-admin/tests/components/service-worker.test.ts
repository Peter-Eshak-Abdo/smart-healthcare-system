import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { describe, expect, it, vi } from 'vitest';

const root = path.resolve(__dirname, '../../..');
const WEB = path.join(root, 'web-admin/public/firebase-messaging-sw.js');
const MOBILE = path.join(root, 'mobile-app/web/firebase-messaging-sw.js');
const PUSH = {
  notification: { title: 'New prescription', body: 'Open SmartHealth to see it.' },
  data: { template: 'rx_issued', notification_id: 'n1', route_web: '/patient/prescriptions', route_mobile: '/p/history' },
};

function start(file: string, windows: Array<{ visibilityState: string }>) {
  const handlers: Record<string, (e: unknown) => void> = {};
  const pages = windows.map((w) => ({ ...w, postMessage: vi.fn(), focus: vi.fn() }));
  const showNotification = vi.fn();
  const openWindow = vi.fn();
  const self = {
    addEventListener: (type: string, fn: (e: unknown) => void) => void (handlers[type] = fn),
    location: { origin: 'https://site.example' },
    clients: { matchAll: async () => pages, openWindow },
    registration: { showNotification },
    skipWaiting: vi.fn(),
  };
  vm.runInNewContext(readFileSync(file, 'utf8'), { self, URL });
  const fire = async (type: string, event: object) => {
    let work: Promise<unknown> = Promise.resolve();
    handlers[type]!({ ...event, waitUntil: (p: Promise<unknown>) => void (work = p) });
    await work;
  };
  return { pages, showNotification, openWindow, fire };
}
const pushEvent = (json: () => unknown) => ({ data: { json } });
const click = (data: object) => ({ notification: { data, close: vi.fn() } });

describe('push service worker', () => {
  it('is the same file in both apps, apart from the line that names the app', () => {
    expect(existsSync(MOBILE)).toBe(true);
    const strip = (f: string) => readFileSync(f, 'utf8').replace(/\r/g, '').replace(/^const APP = .*$/m, '');
    expect(strip(MOBILE)).toBe(strip(WEB));
  });

  it('shows a system notification when the site is closed or in the background', async () => {
    for (const windows of [[], [{ visibilityState: 'hidden' }]]) {
      const sw = start(WEB, windows);
      await sw.fire('push', pushEvent(() => PUSH));
      expect(sw.showNotification).toHaveBeenCalledWith('New prescription', expect.objectContaining({ tag: 'n1', data: PUSH.data }));
    }
  });

  it('leaves it to the page when someone is looking at the site', async () => {
    const sw = start(WEB, [{ visibilityState: 'visible' }]);
    await sw.fire('push', pushEvent(() => PUSH));
    expect(sw.showNotification).not.toHaveBeenCalled();
    expect(sw.pages[0]!.postMessage).toHaveBeenCalledWith(
      expect.objectContaining({ isFirebaseMessaging: true, messageType: 'push-received', data: PUSH.data }),
    );
  });

  it('opens the right page of each app', async () => {
    const web = start(WEB, []);
    await web.fire('notificationclick', click(PUSH.data));
    expect(web.openWindow).toHaveBeenCalledWith('https://site.example/patient/prescriptions');
    const mobile = start(MOBILE, []);
    await mobile.fire('notificationclick', click(PUSH.data));
    expect(mobile.openWindow).toHaveBeenCalledWith('https://site.example/#/p/history');
  });

  it('uses a tab that is already open', async () => {
    const sw = start(WEB, [{ visibilityState: 'hidden' }]);
    await sw.fire('notificationclick', click(PUSH.data));
    expect(sw.pages[0]!.postMessage).toHaveBeenCalledWith({ type: 'sh-open', route: '/patient/prescriptions', notification_id: 'n1' });
    expect(sw.pages[0]!.focus).toHaveBeenCalled();
    expect(sw.openWindow).not.toHaveBeenCalled();
  });

  it('never opens another site and survives a broken message', async () => {
    for (const route_web of ['https://evil.example', '//evil.example', '/\\evil.example', 'javascript:alert(1)', 7]) {
      const sw = start(WEB, []);
      await sw.fire('notificationclick', click({ route_web }));
      expect(sw.openWindow).toHaveBeenCalledWith('https://site.example/');
    }
    const sw = start(WEB, []);
    await sw.fire('push', pushEvent(() => JSON.parse('not json')));
    expect(sw.showNotification).not.toHaveBeenCalled();
  });
});
