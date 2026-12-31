// Everything that runs before Flutter. It is a file and not inline code, because the site's security
// policy (firebase.json) forbids inline scripts.
(function () {
  'use strict';
  const FIREBASE = 'https://www.gstatic.com/firebasejs/13.3.0/firebase-'; // same version as firebase_core_web
  const PUSH_SCOPE = '/firebase-cloud-messaging-push-scope';

  // Returning visitors may still run an older Flutter service worker that serves a cached app shell.
  // Unregister it and drop its caches once, then reload so the fresh build is used. The push worker stays.
  function removeOldWorkers() {
    if (!('serviceWorker' in navigator) || sessionStorage.getItem('sh-sw-cleaned')) return;
    navigator.serviceWorker
      .getRegistrations()
      .then(async (all) => {
        const old = all.filter((r) => !r.scope.endsWith(PUSH_SCOPE));
        if (!old.length) return;
        sessionStorage.setItem('sh-sw-cleaned', '1');
        await Promise.all(old.map((r) => r.unregister()));
        const keys = window.caches ? await caches.keys() : [];
        await Promise.all(keys.map((k) => caches.delete(k)));
        location.reload();
      })
      .catch(() => {});
  }

  // Normalise stray path prefixes (e.g. https://host/asdc#/login) to the app root so the URL is
  // always <origin>/#/route, which is the only form the hash router and Firebase Hosting serve.
  function normaliseAddress() {
    const base = new URL(document.baseURI).pathname;
    if (location.pathname !== base && location.pathname !== `${base}index.html`) {
      history.replaceState(null, '', base + location.search + (location.hash || '#/login'));
    }
    if (!location.hash || location.hash === '#') {
      history.replaceState(null, '', `${base}${location.search}#/login`);
    }
  }

  // A tapped notification: the push worker says which page to show (see firebase-messaging-sw.js).
  function followNotifications() {
    if (!('serviceWorker' in navigator)) return;
    navigator.serviceWorker.addEventListener('message', (event) => {
      const data = event.data || {};
      if (data.type === 'sh-open' && /^\/(?![/\\])/.test(data.route)) location.hash = `#${data.route}`;
    });
    navigator.serviceWorker.startMessages();
  }

  // FlutterFire would add these with an inline script. It skips that when they are already here.
  async function loadFirebase() {
    const core = await import(`${FIREBASE}app.js`);
    const [auth, messaging] = await Promise.all([import(`${FIREBASE}auth.js`), import(`${FIREBASE}messaging.js`)]);
    Object.assign(window, { firebase_auth: auth, firebase_messaging: messaging, firebase_core: core });
  }

  function startFlutter() {
    const script = document.createElement('script');
    script.src = 'flutter_bootstrap.js';
    document.body.append(script);
  }

  for (const step of [removeOldWorkers, normaliseAddress, followNotifications]) {
    try {
      step();
    } catch {
      // Never block the start.
    }
  }
  window.addEventListener('flutter-first-frame', () => {
    const splash = document.getElementById('sh-splash');
    if (!splash) return;
    splash.style.opacity = '0';
    setTimeout(() => splash.remove(), 400);
  });
  // Without a connection the app still starts, because the offline emergency card must open.
  const patience = new Promise((resolve) => setTimeout(resolve, 8000));
  Promise.race([loadFirebase().catch(() => {}), patience]).then(startFlutter);
})();
