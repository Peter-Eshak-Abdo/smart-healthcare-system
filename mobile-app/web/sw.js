/**
 * Lets the patient site open without internet: the app itself, its pictures and letters, the assistant's knowledge
 * and the page guides. The newest version is always asked for first, so an update is never hidden.
 * Answers of the API are not kept here. The app saves the patient's own pages itself, encrypted.
 */
const APP = 'sh-app-1';
const FOREVER = 'sh-forever-1';
const SHELL = [
  '/', '/boot.js', '/flutter_bootstrap.js', '/main.dart.js', '/manifest.json', '/favicon.png', '/icons/icon.svg',
  '/icons/Icon-192.png', '/icons/Icon-512.png', '/assets/AssetManifest.bin.json', '/assets/FontManifest.json',
  '/assets/assets/offline/kit.json', '/assets/assets/guides/pages.json',
];
/** Files whose address changes with their content: no need to ask again. */
const fixed = (url) => /^https:\/\/(www\.gstatic\.com\/(firebasejs|flutter-canvaskit)|fonts\.gstatic\.com)\//.test(url.href);
const ours = (url) =>
  url.origin === self.location.origin && !/^\/(downloads|guides\/videos|v1|__)\//.test(url.pathname) && url.pathname !== '/sw.js';

async function keep(url) {
  const cache = await caches.open(fixed(url) ? FOREVER : APP);
  const key = url.origin === self.location.origin ? url.pathname : url.href;
  if (await cache.match(key)) return;
  const res = await fetch(url.href);
  if (res.status === 200) await cache.put(key, res);
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    Promise.all(SHELL.map((path) => keep(new URL(path, self.location.origin)).catch(() => undefined))).then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

/** The page names what it loaded before this worker was there. */
self.addEventListener('message', (event) => {
  if (event.data?.type !== 'sh-keep') return;
  const urls = event.data.urls.map((u) => new URL(u)).filter((u) => fixed(u) || ours(u));
  event.waitUntil(Promise.all(urls.map((u) => keep(u).catch(() => undefined))));
});

async function newestOrKept(request, key) {
  const cache = await caches.open(APP);
  const fresh = fetch(request).then(async (res) => {
    if (res.status === 200) await cache.put(key, res.clone());
    return res;
  });
  const kept = await cache.match(key);
  if (!kept) return fresh;
  // A connection that hangs must not keep the app closed.
  const patience = new Promise((resolve) => setTimeout(() => resolve(kept), 6000));
  return Promise.race([fresh.catch(() => kept), patience]);
}

async function keptFirst(request) {
  const cache = await caches.open(FOREVER);
  const kept = await cache.match(request.url);
  if (kept) return kept;
  const res = await fetch(request);
  if (res.status === 200) await cache.put(request.url, res.clone());
  return res;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || request.headers.has('range')) return;
  const url = new URL(request.url);
  if (fixed(url)) return event.respondWith(keptFirst(request));
  if (!ours(url)) return;
  // Every page of the app is the same file.
  event.respondWith(newestOrKept(request, request.mode === 'navigate' ? '/' : url.pathname));
});
