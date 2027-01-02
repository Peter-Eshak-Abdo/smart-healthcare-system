import { getApps } from 'firebase-admin/app';
import { getMessaging } from 'firebase-admin/messaging';
import type { Logger } from 'pino';
import type { AppEnv } from '../config/env.js';
import type { PushTokenDoc } from '../firebase/firestore-types.js';
import { channelOf } from './push-channels.js';

/** Everybody who allowed notifications. Next to it there is one topic for each role, named like the role. */
export const TOPIC_ALL = 'all';

/**
 * Groups for campaigns written in the Firebase console, so that a message can go to patients only. Messages of this API
 * never use them: those go to one person.
 */
export interface PushTopics {
  /** True when Firebase has noted it. It never throws: a campaign group is no reason to refuse a device. */
  join(address: string, role: string): Promise<boolean>;
  leave(address: string, role: string): Promise<void>;
}

/** The Firebase address of a device; a browser with its own web push has none. */
export function firebaseAddress(d: Pick<PushTokenDoc, 'token' | 'fallback'>): string | null {
  return channelOf(d.token) === 'fcm' ? d.token : (d.fallback ?? null);
}

export function createPushTopics(env: Pick<AppEnv, 'FCM_ENABLED' | 'FIREBASE_PROJECT_ID'>, logger: Logger): PushTopics {
  const change = async (action: 'subscribeToTopic' | 'unsubscribeFromTopic', address: string, role: string) => {
    const app = getApps()[0];
    // Firebase has no messaging behind local `demo-` projects.
    if (!app || env.FCM_ENABLED === false || env.FIREBASE_PROJECT_ID?.startsWith('demo-')) return false;
    try {
      const done = await Promise.all([TOPIC_ALL, role].map((topic) => getMessaging(app)[action](address, topic)));
      return done.every((r) => r.failureCount === 0);
    } catch (err) {
      logger.warn({ action, err: err instanceof Error ? err.message : 'failed' }, 'A campaign group was not changed');
      return false;
    }
  };
  return {
    join: (address, role) => change('subscribeToTopic', address, role),
    async leave(address, role) {
      await change('unsubscribeFromTopic', address, role);
    },
  };
}

/** Called wherever devices are forgotten, so that a signed-out device gets no campaigns either. */
export async function leaveTopics(topics: PushTopics, devices: PushTokenDoc[]): Promise<void> {
  await Promise.all(
    devices.map(async (d) => {
      const address = firebaseAddress(d);
      if (address && d.topic_role) await topics.leave(address, d.topic_role);
    }),
  );
}
