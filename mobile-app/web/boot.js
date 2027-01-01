// Everything that runs before Flutter. It is a file and not inline code, because the site's security
// policy (firebase.json) forbids inline scripts.
(function () {
  'use strict';
  const FIREBASE = 'https://www.gstatic.com/firebasejs/13.3.0/firebase-'; // same version as firebase_core_web
  const PUSH_SCOPE = '/firebase-cloud-messaging-push-scope';

  // Returning visitors may still run an older Flutter service worker that serves a cached app shell.
  // Unregister it and drop its caches once, then reload so the fresh build is used. The push worker and our own
  // worker (sw.js) stay.
  function removeOldWorkers() {
    if (!('serviceWorker' in navigator) || sessionStorage.getItem('sh-sw-cleaned')) return;
    navigator.serviceWorker
      .getRegistrations()
      .then(async (all) => {
        const ours = (r) => [r.active, r.waiting, r.installing].some((w) => w && new URL(w.scriptURL).pathname.endsWith('/sw.js'));
        const old = all.filter((r) => !r.scope.endsWith(PUSH_SCOPE) && !ours(r));
        if (!old.length) return;
        sessionStorage.setItem('sh-sw-cleaned', '1');
        await Promise.all(old.map((r) => r.unregister()));
        const keys = window.caches ? await caches.keys() : [];
        await Promise.all(keys.map((k) => caches.delete(k)));
        location.reload();
      })
      .catch(() => {});
  }

  // The page is always <origin>/#/route, which is the only form the hash router and Firebase Hosting serve.
  // An address without a hash, such as /ar/login?role=doctor, becomes that route; the router knows the
  // addresses of the web portal too. A stray path before a hash (https://host/asdc#/login) is dropped.
  function normaliseAddress() {
    const base = new URL(document.baseURI).pathname;
    const path = location.pathname.slice(base.length - 1);
    if (!location.hash && path.length > 1 && path !== '/index.html') {
      history.replaceState(null, '', `${base}#${path}${location.search}`);
      return;
    }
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

  // Keeps the app for opening without internet (sw.js).
  function keepForOffline() {
    if (!('serviceWorker' in navigator)) return;
    window.addEventListener('flutter-first-frame', async () => {
      try {
        if (navigator.onLine) await navigator.serviceWorker.register('sw.js');
        const ready = await navigator.serviceWorker.ready;
        const tell = () => {
          const urls = performance.getEntriesByType('resource').map((e) => e.name);
          ready.active.postMessage({ type: 'sh-keep', urls });
        };
        tell();
        setTimeout(tell, 8000); // letters and pictures that came later
      } catch {
        // The site works without it, only not offline.
      }
    });
  }

  // "Install App": the browser says when it can; the app asks with its own button.
  function offerInstall() {
    let offer = null;
    window.addEventListener('beforeinstallprompt', (event) => {
      event.preventDefault();
      offer = event;
    });
    window.addEventListener('appinstalled', () => (offer = null));
    window.shInstall = {
      state() {
        if (matchMedia('(display-mode: standalone)').matches || navigator.standalone) return 'none';
        if (offer) return 'ready';
        return /iPhone|iPad/.test(navigator.userAgent) ? 'ios' : 'none';
      },
      async ask() {
        if (!offer) return false;
        const asked = offer;
        offer = null;
        await asked.prompt();
        return (await asked.userChoice).outcome === 'accepted';
      },
    };
  }

  // The tab and the start picture carry the sign of the role that is signed in. null is the general icon.
  function paintRole(role) {
    const src = role ? `icons/roles/${role}.png` : null;
    for (const link of document.querySelectorAll('link[rel="icon"], link[rel="alternate icon"]')) {
      link.dataset.plain ??= link.getAttribute('href');
      link.dataset.type ??= link.type;
      link.href = src ?? link.dataset.plain;
      link.type = src ? 'image/png' : link.dataset.type;
    }
  }
  window.shRole = (role) => {
    try {
      if (role) localStorage.setItem('sh-role', role);
      else localStorage.removeItem('sh-role');
    } catch {
      // Private windows may refuse; the tab still changes.
    }
    paintRole(role);
  };
  function lastRole() {
    const role = localStorage.getItem('sh-role');
    if (!/^[a-z_]{3,20}$/.test(role ?? '')) return;
    paintRole(role);
    const drawn = document.querySelector('#sh-splash svg');
    const picture = new Image(72, 72);
    picture.alt = '';
    picture.onload = () => drawn?.replaceWith(picture);
    picture.src = `icons/roles/${role}.png`;
  }

  // Two soft notes for a medicine reminder on an open page.
  window.shChime = () => {
    try {
      const sound = new AudioContext();
      [660, 880].forEach((pitch, i) => {
        const note = sound.createOscillator();
        const volume = sound.createGain();
        const at = sound.currentTime + i * 0.28;
        note.frequency.value = pitch;
        volume.gain.setValueAtTime(0.0001, at);
        volume.gain.exponentialRampToValueAtTime(0.25, at + 0.04);
        volume.gain.exponentialRampToValueAtTime(0.0001, at + 0.5);
        note.connect(volume).connect(sound.destination);
        note.start(at);
        note.stop(at + 0.55);
      });
    } catch {
      // No sound on this device; the message is on the screen.
    }
  };

  function startFlutter() {
    const script = document.createElement('script');
    script.src = 'flutter_bootstrap.js';
    document.body.append(script);
  }

  for (const step of [lastRole, removeOldWorkers, normaliseAddress, followNotifications, keepForOffline, offerInstall]) {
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
