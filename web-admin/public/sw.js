/**
 * Makes the portal open without internet. It keeps three things:
 *   - the offline page and the emergency card in both languages with the scripts, styles and letters it needs, and the assistant's knowledge;
 *   - files whose name changes with their content (/_next/static), pictures and icons;
 *   - answers of the public reference lists (medicines, specialties), shown at once and refreshed behind the scenes.
 * It never keeps an answer with personal data. Those are saved, encrypted, by lib/offline/vault.ts.
 */
const VERSION = new URL(self.location.href).searchParams.get('v') || 'dev';
const SHELL = `sh-shell-${VERSION}`;
const MEDIA = 'sh-media-1';
const REFERENCE = 'sh-reference-1';

const PAGES = ['/offline', '/en/offline', '/emergency-card', '/en/emergency-card'];
const FILES = ['/offline/kit.json', '/manifest.webmanifest', '/manifest-en.webmanifest', '/icon-192.png', '/icon-512.png', '/favicon.ico'];

/** The scripts, styles and letters named in a page. */
function filesOf(html) {
  const found = html.matchAll(/(?:\/_next\/)?static\/(?:chunks|css|media)\/[^"'\\\s)<>]+/g);
  return [...new Set([...found].map((m) => (m[0].startsWith('/') ? m[0] : `/_next/${m[0]}`)))];
}

async function keep(cache, url) {
  if (await cache.match(url)) return;
  const res = await fetch(url, { cache: 'no-cache' });
  if (res.ok) await cache.put(url, res);
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(SHELL);
      for (const page of PAGES) {
        // Without cookies and with its own language: a visitor who reads English would be sent from /offline to /en/offline.
        const res = await fetch(page, {
          cache: 'no-cache', credentials: 'omit', headers: { 'Accept-Language': page.startsWith('/en') ? 'en' : 'ar' },
        });
        if (!res.ok || res.redirected) throw new Error(`offline page ${res.status}`);
        const html = await res.clone().text();
        await cache.put(page, res);
        await Promise.all(filesOf(html).map((file) => keep(cache, file)));
      }
      await Promise.all(FILES.map((file) => keep(cache, file).catch(() => undefined)));
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys()) {
        if (name.startsWith('sh-shell-') && name !== SHELL) await caches.delete(name);
      }
      await self.clients.claim();
    })(),
  );
});

async function firstKept(request, cacheName) {
  const kept = await caches.match(request, { ignoreVary: true });
  if (kept) return kept;
  const res = await fetch(request);
  if (res.ok && res.status === 200) {
    const cache = await caches.open(cacheName);
    await cache.put(request, res.clone());
  }
  return res;
}

async function keptThenRefreshed(event) {
  const cache = await caches.open(REFERENCE);
  const key = event.request.url;
  const kept = await cache.match(key);
  const fresh = fetch(event.request).then(async (res) => {
    if (res.ok) {
      await cache.put(key, res.clone());
      const keys = await cache.keys();
      if (keys.length > 120) await cache.delete(keys[0]);
    }
    return res;
  });
  if (!kept) return fresh;
  event.waitUntil(fresh.catch(() => undefined));
  return kept;
}

async function page(request, url) {
  try {
    return await fetch(request);
  } catch {
    const path = url.pathname.replace(/\/$/, '');
    const offline = path === '/en' || path.startsWith('/en/') ? '/en/offline' : '/offline';
    if (PAGES.includes(path)) return (await caches.match(path)) ?? Response.error();
    // A real address, so that the page finds itself where it was built for.
    return Response.redirect(`${offline}?from=${encodeURIComponent(url.pathname)}`, 302);
  }
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (request.mode === 'navigate') return event.respondWith(page(request, url));
  if (/^\/v1\/ref\/(drugs|specialties|allergens|facilities)/.test(url.pathname)) return event.respondWith(keptThenRefreshed(event));
  if (url.pathname.startsWith('/v1/') || url.pathname.startsWith('/api/')) return;
  // Parts of a film are asked for piece by piece; those go to the network.
  if (request.headers.has('range')) return;
  if (url.pathname.startsWith('/_next/static/')) return event.respondWith(firstKept(request, SHELL));
  if (/^\/(offline\/|guides\/images\/|brand\/)|\.(png|ico|svg|webp|webmanifest|woff2)$/.test(url.pathname)) {
    event.respondWith(firstKept(request, MEDIA));
  }
});

/* Medicine reminders that this browser showed itself (lib/reminders). */
self.addEventListener('notificationclick', (event) => {
  const { action, notification } = event;
  const data = notification.data ?? {};
  notification.close();
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      const message = { type: 'sh-dose', action: action || 'open', dose: data.dose };
      const [open] = windows;
      if (open) {
        open.postMessage(message);
        return open.focus();
      }
      const query = data.dose && action ? `?dose=${encodeURIComponent(JSON.stringify(message))}` : '';
      return self.clients.openWindow(`${data.url || '/patient/medicines'}${query}`);
    })(),
  );
});
