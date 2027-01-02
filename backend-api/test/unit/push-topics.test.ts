import { beforeEach, describe, expect, it } from 'vitest';
import { COLLECTIONS, type PushTokenDoc } from '../../src/firebase/firestore-types.js';
import type { PushTopics } from '../../src/integrations/push-topics.js';
import { World } from '../helpers/world.js';

const TOKEN = 'fcm-token-of-a-shared-browser-0001';

describe('groups for campaigns from the Firebase console', () => {
  let w: World;
  let log: string[];
  let works: boolean;
  const link = (user: string, body: object = {}) => w.call('put', '/notifications/push-tokens', user, { token: TOKEN, platform: 'web', ...body });
  const device = () => w.db.rows<PushTokenDoc>(COLLECTIONS.pushTokens)[0];

  beforeEach(() => {
    log = [];
    works = true;
    const pushTopics: PushTopics = {
      join: async (address, role) => (log.push(`+${role} ${address}`), works),
      leave: async (address, role) => void log.push(`-${role} ${address}`),
    };
    w = new World({ deps: { pushTopics } });
  });

  it('puts a device into the group of its role once', async () => {
    const me = w.patient();
    await link(me);
    await link(me);
    expect(log).toEqual([`+patient ${TOKEN}`]);
    expect(device()?.topic_role).toBe('patient');
  });

  it('links the device even when Firebase refuses, and tries again next time', async () => {
    const me = w.patient();
    works = false;
    expect((await link(me)).status).toBe(200);
    expect(device()?.topic_role).toBeNull();
    works = true;
    await link(me);
    expect(device()?.topic_role).toBe('patient');
  });

  it('moves a shared browser to the role of the next person', async () => {
    await link(w.patient());
    await link(w.user('doctor'));
    expect(log).toEqual([`+patient ${TOKEN}`, `-patient ${TOKEN}`, `+doctor ${TOKEN}`]);
  });

  it('takes the device out when it is unlinked and after signing out', async () => {
    const me = w.patient();
    const { id } = (await link(me)).body;
    await w.call('delete', `/notifications/push-tokens/${id}`, w.patient());
    expect(log).toHaveLength(1);
    await w.call('delete', `/notifications/push-tokens/${id}`, me);
    expect(log.at(-1)).toBe(`-patient ${TOKEN}`);
    await link(me);
    expect((await w.call('post', '/auth/logout', me)).status).toBeLessThan(300);
    expect(log.slice(2)).toEqual([`+patient ${TOKEN}`, `-patient ${TOKEN}`]);
    expect(device()).toBeUndefined();
  });
});
