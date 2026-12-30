'use client';

import type { z } from 'zod';
import type { RegisterPushTokenResponseSchema } from '@smarthealth/contracts';
import { apiFetch } from '@/lib/api/client';
import { FIREBASE_WEB_CONFIG } from '@/lib/env';
import { getFirebaseBrowserApp } from '@/lib/firebase/client';

/** `blocked`: the person said no, and only the browser's own settings can undo that. */
export type PushState = 'unsupported' | 'blocked' | 'off' | 'on';

const SCRIPT = '/firebase-messaging-sw.js';
// Its own scope: the worker receives push messages but never sits between a page and the network.
const SCOPE = '/firebase-cloud-messaging-push-scope';

function supported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'Notification' in window &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    Boolean(FIREBASE_WEB_CONFIG.messagingSenderId && FIREBASE_WEB_CONFIG.appId) &&
    // Firebase has no messaging behind local `demo-` projects.
    !FIREBASE_WEB_CONFIG.projectId.startsWith('demo-')
  );
}

export function pushState(): PushState {
  if (!supported()) return 'unsupported';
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

/**
 * Links this browser to the signed-in user. Call it only after sign-in: the API stores the token under
 * the user of the request. Without `ask` it never opens the browser's permission question.
 */
export async function linkPush({ ask }: { ask: boolean }): Promise<PushState> {
  if (pushState() === 'off' && ask) await Notification.requestPermission();
  const state = pushState();
  const app = getFirebaseBrowserApp();
  if (state !== 'on' || !app) return state;
  const { getMessaging, getToken } = await import('firebase/messaging');
  const token = await getToken(getMessaging(app), { serviceWorkerRegistration: await activeWorker() });
  await apiFetch<z.infer<typeof RegisterPushTokenResponseSchema>>('/v1/notifications/push-tokens', {
    method: 'PUT',
    body: { token, platform: 'web' },
  });
  return 'on';
}

/** After sign-out. The API has already forgotten the token; this makes the browser forget it as well. */
export async function unlinkPush(): Promise<void> {
  if (pushState() !== 'on') return;
  const registration = await navigator.serviceWorker.getRegistration(SCOPE);
  for (const shown of (await registration?.getNotifications()) ?? []) shown.close();
  await registration?.unregister();
}
