/* Push messages for this site. No libraries and no network calls: the message carries all that is needed. */
const APP = 'mobile';

self.addEventListener('install', () => self.skipWaiting());

/** The page to open. Only addresses on this site are accepted, whatever the message says. */
function target(data) {
  const route = data[`route_${APP}`];
  const safe = typeof route === 'string' && /^\/(?![/\\])/.test(route) ? route : '/';
  return { route: safe, url: new URL(APP === 'mobile' ? `/#${safe}` : safe, self.location.origin).href };
}

/** The sign of the person's role, if it is a picture of this site. */
function ownPicture(address) {
  try {
    const url = new URL(address);
    return url.origin === self.location.origin ? url.href : null;
  } catch {
    return null;
  }
}

const openWindows = () => self.clients.matchAll({ type: 'window', includeUncontrolled: true });

self.addEventListener('push', (event) => {
  event.waitUntil(
    (async () => {
      let message;
      try {
        message = event.data.json();
      } catch {
        return;
      }
      // Someone is looking at the site: the page shows its own toast instead of a system notification.
      const visible = (await openWindows()).filter((w) => w.visibilityState === 'visible');
      if (visible.length > 0) {
        // The shape the Firebase SDK listens for, so `onMessage` works in both apps.
        for (const w of visible) w.postMessage({ ...message, isFirebaseMessaging: true, messageType: 'push-received' });
        return;
      }
      const { title = 'SmartHealth', body = '' } = message.notification ?? {};
      const data = message.data ?? {};
      await self.registration.showNotification(title, {
        body,
        data,
        tag: data.notification_id,
        dir: 'auto',
        icon: ownPicture(data.icon) ?? (APP === 'mobile' ? '/icons/Icon-192.png' : '/icon-192.png'),
        requireInteraction: data.template === 'emergency_break_glass',
      });
    })(),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const data = event.notification.data ?? {};
  const { route, url } = target(data);
  event.waitUntil(
    (async () => {
      const [open] = await openWindows();
      if (!open) return self.clients.openWindow(url);
      open.postMessage({ type: 'sh-open', route, notification_id: data.notification_id });
      return open.focus();
    })(),
  );
});
