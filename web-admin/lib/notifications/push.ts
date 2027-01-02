'use client';

import type { z } from 'zod';
import type { PushConfigResponseSchema, RegisterPushTokenResponseSchema } from '@smarthealth/contracts';
import { apiFetch } from '@/lib/api/client';
import { FIREBASE_WEB_CONFIG } from '@/lib/env';
import { getFirebaseBrowserApp } from '@/lib/firebase/client';
import { leaveOneSignal, linkOneSignal } from './onesignal';

/** `blocked`: the person said no, and only the browser's own settings can undo that. */
export type PushState = 'unsupported' | 'blocked' | 'off' | 'on';

const SCRIPT = '/firebase-messaging-sw.js';
// Its own scope: the worker receives push messages but never sits between a page and the network.
const SCOPE = '/firebase-cloud-messaging-push-scope';

type PushConfig = z.infer<typeof PushConfigResponseSchema>;
/** Which service the server sends through. Kept until the page is loaded again. */
let config: PushConfig | null = null;

const firebaseReady = (): boolean =>
  Boolean(FIREBASE_WEB_CONFIG.messagingSenderId && FIREBASE_WEB_CONFIG.appId) &&
  // Firebase has no messaging behind local `demo-` projects.
  !FIREBASE_WEB_CONFIG.projectId.startsWith('demo-');

export function pushState(): PushState {
  const browser = typeof window !== 'undefined' && 'Notification' in window && 'serviceWorker' in navigator && 'PushManager' in window;
  if (!browser || !(firebaseReady() || config?.onesignal || config?.vapid_public_key)) return 'unsupported';
  if (Notification.permission === 'denied') return 'blocked';
  return Notification.permission === 'granted' ? 'on' : 'off';
}

async function activeWorker(): Promise<ServiceWorkerRegistration> {
  const registration = await navigator.serviceWorker.register(SCRIPT, { scope: SCOPE });
  const worker = registration.installing ?? registration.waiting;
  if (!registration.active && worker) {
    await new Promise<void>((resolve) => {
      worker.addEventListener('statechange', () => worker.state === 'activated' && resolve());
    });
  }
  return registration;
}

/** Our own web push: the browser's subscription is the address, and no company's library is loaded. */
async function subscribe(key: string): Promise<string> {
  const { pushManager } = await activeWorker();
  const bytes = Uint8Array.from(atob(key.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
  const old = await pushManager.getSubscription();
  const same = old?.options.applicationServerKey && String(new Uint8Array(old.options.applicationServerKey)) === String(bytes);
  // A subscription made with another key cannot be used with this one.
  if (old && !same) await old.unsubscribe();
  const now = old && same ? old : await pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes });
  const { endpoint, keys } = now.toJSON();
  return JSON.stringify({ endpoint, keys });
}

async function dropOwnWorker(): Promise<void> {
  const registration = await navigator.serviceWorker.getRegistration(SCOPE);
  for (const shown of (await registration?.getNotifications()) ?? []) shown.close();
  await registration?.unregister();
}

/** The address of this browser on exactly one service, so that no message comes twice. */
async function address(): Promise<string | null> {
  if (config?.onesignal) {
    // A blocker may stop OneSignal's script; the next service then takes over.
    const id = await linkOneSignal(config.onesignal).catch(() => null);
    if (id) {
      await dropOwnWorker().catch(() => undefined);
      return `onesignal:${id}`;
    }
  }
  if (config?.vapid_public_key) return subscribe(config.vapid_public_key);
  const app = getFirebaseBrowserApp();
  if (!app || !firebaseReady()) return null;
  const { getMessaging, getToken } = await import('firebase/messaging');
  return getToken(getMessaging(app), { serviceWorkerRegistration: await activeWorker() });
}

/**
 * Links this browser to the signed-in user. Call it only after sign-in: the API stores the address under
 * the user of the request. Without `ask` it never opens the browser's permission question.
 */
export async function linkPush({ ask }: { ask: boolean }): Promise<PushState> {
  // An older server does not know this question yet: then it is Firebase, as before.
  config ??= await apiFetch<PushConfig>('/v1/notifications/push-config').catch(() => null);
  if (pushState() === 'off' && ask) await Notification.requestPermission();
  const state = pushState();
  if (state !== 'on') return state;
  const token = await address();
  if (!token) return state;
  await apiFetch<z.infer<typeof RegisterPushTokenResponseSchema>>('/v1/notifications/push-tokens', {
    method: 'PUT',
    body: { token, platform: 'web' },
  });
  return 'on';
}

/** After sign-out. The API has already forgotten the address; this makes the browser forget it as well. */
export async function unlinkPush(): Promise<void> {
  if (pushState() !== 'on') return;
  await leaveOneSignal();
  await dropOwnWorker();
}
