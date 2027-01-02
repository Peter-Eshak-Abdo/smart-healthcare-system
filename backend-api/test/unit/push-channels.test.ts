import { AdminNotificationsResponseSchema } from '@smarthealth/contracts';
import * as webpush from 'web-push';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { acceptsToken, createPushSender, readSubscription } from '../../src/integrations/push-channels.js';
import { COLLECTIONS, type PushTokenDoc } from '../../src/firebase/firestore-types.js';
import { enqueueOutboxNotification } from '../../src/firebase/firestore-helpers.js';
import { createNotifier, type PushMessage } from '../../src/integrations/notifier.js';
import { InMemoryRedis } from '../../src/integrations/redis.js';
import { createLogger } from '../../src/shared/logger.js';
import { processOutboxBatch } from '../../src/workers/outbox.js';
import { FakeDb } from '../helpers/fake-db.js';
import { World } from '../helpers/world.js';

const logger = createLogger('silent');
const vapid = webpush.generateVAPIDKeys();
const PHONE = 'onesignal:11111111-2222-4333-8444-555555555555';
const PHONE_2 = 'onesignal:99999999-2222-4333-8444-555555555555';
const browser = (endpoint = 'https://fcm.googleapis.com/fcm/send/abc') => JSON.stringify({ endpoint, keys: { p256dh: 'p'.repeat(87), auth: 'a'.repeat(22) } });
const env = {
  PORTAL_URL: 'https://portal.test', ONESIGNAL_APP_ID: 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee', ONESIGNAL_REST_API_KEY: 'test-rest-key-for-onesignal',
  VAPID_PUBLIC_KEY: vapid.publicKey, VAPID_PRIVATE_KEY: vapid.privateKey,
};
const message: PushMessage = { title: 'Prescription dispensed', body: 'Open SmartHealth', data: { route_web: '/patient/prescriptions', notification_id: '5f0c6a52-4c5f-4b6e-9d52-0d4c2c5e9a11', icon: 'https://portal.test/brand/roles/patient.png' } };
const answer = (body: unknown, status = 200) => vi.fn(async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch & ReturnType<typeof vi.fn>;
const fcmOk = () => ({ sendToTokens: vi.fn(async (tokens: string[]) => ({ invalidTokens: [], results: [{ channel: 'fcm' as const, sent: tokens.length, failed: 0 }] })) });

describe('push messages reach each device through its own channel', () => {
  it('OneSignal gets the subscription numbers, the page to open and a number against repeats', async () => {
    const fetchImpl = answer({ id: 'message-1' });
    const r = await createPushSender(env, logger, { fetchImpl, fcm: fcmOk() }).sendToTokens([PHONE], message);
    const [url, init] = fetchImpl.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://api.onesignal.com/notifications');
    expect((init.headers as Record<string, string>).Authorization).toBe(`Key ${env.ONESIGNAL_REST_API_KEY}`);
    expect(JSON.parse(init.body as string)).toMatchObject({
      app_id: env.ONESIGNAL_APP_ID, target_channel: 'push', include_subscription_ids: [PHONE.slice(10)], headings: { en: message.title },
      web_url: 'https://portal.test/patient/prescriptions', idempotency_key: message.data.notification_id, chrome_web_icon: message.data.icon,
    });
    expect(r).toEqual({ invalidTokens: [], results: [{ channel: 'onesignal', sent: 1, failed: 0, message_id: 'message-1' }] });
  });

  it('forgets a device that OneSignal no longer knows', async () => {
    const some = await createPushSender(env, logger, { fetchImpl: answer({ id: 'm', errors: { invalid_player_ids: [PHONE_2.slice(10)] } }) }).sendToTokens([PHONE, PHONE_2], message);
    expect(some.invalidTokens).toEqual([PHONE_2]);
    const none = await createPushSender(env, logger, { fetchImpl: answer({ id: '', errors: ['All included players are not subscribed'] }) }).sendToTokens([PHONE], message);
    expect(none.invalidTokens).toEqual([PHONE]);
  });

  it('when OneSignal is down, the phone is reached through Firebase', async () => {
    const fcm = fcmOk();
    const sender = createPushSender(env, logger, { fetchImpl: answer({}, 503), fcm });
    const r = await sender.sendToTokens([PHONE], message, new Map([[PHONE, 'firebase-token-of-the-phone']]));
    expect(fcm.sendToTokens).toHaveBeenCalledWith(['firebase-token-of-the-phone'], message);
    expect(r.invalidTokens).toEqual([]);
    expect(r.results).toEqual([{ channel: 'onesignal', sent: 0, failed: 1 }, { channel: 'fcm', sent: 1, failed: 0 }]);
    // Nobody reached at all: an error, so that the queue tries again.
    await expect(sender.sendToTokens([PHONE], message)).rejects.toThrow('onesignal_http_503');
  });

  it('our own web push sends the same message, and removes a browser that is gone', async () => {
    const sendWeb = vi.fn<(to: webpush.PushSubscription, payload: string) => Promise<webpush.SendResult>>(async (to) => {
      if (to.endpoint.endsWith('/gone')) throw Object.assign(new Error('gone'), { statusCode: 410 });
      return { statusCode: 201, body: '', headers: {} };
    });
    const gone = browser('https://updates.push.services.mozilla.com/wpush/gone');
    const r = await createPushSender(env, logger, { sendWeb: sendWeb as never }).sendToTokens([browser(), gone], message);
    expect(JSON.parse(sendWeb.mock.calls[0]![1])).toEqual({ notification: { title: message.title, body: message.body }, data: message.data });
    expect(r).toEqual({ invalidTokens: [gone], results: [{ channel: 'webpush', sent: 1, failed: 1 }] });
  });

  it('never posts to an address that is not a push service', () => {
    for (const bad of ['https://example.com/x', 'http://fcm.googleapis.com/x', 'https://fcm.googleapis.com.example.com/x', 'https://127.0.0.1/x', 'https://fcm.googleapis.com:8443/x']) {
      expect(readSubscription(browser(bad)), bad).toBeNull();
      expect(acceptsToken(env, browser(bad)), bad).toBe(false);
    }
    expect(acceptsToken(env, browser())).toBe(true);
    expect(acceptsToken(env, PHONE)).toBe(true);
    expect(acceptsToken({ PORTAL_URL: 'https://portal.test' }, PHONE)).toBe(false);
    expect(acceptsToken({ PORTAL_URL: 'https://portal.test' }, browser())).toBe(false);
  });

  it('the queue keeps what happened on each channel', async () => {
    const db = new FakeDb()
      .seed(COLLECTIONS.users, 'u1', { preferred_locale: 'en', role: 'patient' })
      .seed(COLLECTIONS.pushTokens, 't1', { user_id: 'u1', token: PHONE, platform: 'android', fallback: null } as Partial<PushTokenDoc>)
      .seed(COLLECTIONS.outboxEvents, 'n1', { user_id: 'u1', channel: 'push', template: 'rx_issued', payload: {}, status: 'pending', attempts: 0, created_at: '2027-01-02T10:00:00.000Z' });
    const notifier = createNotifier({
      logger, db: db.asFirestore(), redis: new InMemoryRedis(), fieldCipher: { decrypt: (v: string) => v },
      env: { ...env, FCM_ENABLED: true, SMS_PROVIDER: 'none', TWILIO_ACCOUNT_SID: undefined, TWILIO_AUTH_TOKEN: undefined, TWILIO_FROM: undefined, SMS_WEBHOOK_URL: undefined, SMS_WEBHOOK_TOKEN: undefined },
      pushSender: createPushSender(env, logger, { fetchImpl: answer({ id: 'm-7' }) }),
    });
    await processOutboxBatch(db.asFirestore(), notifier, logger);
    const saved = (await db.asFirestore().collection(COLLECTIONS.outboxEvents).doc('n1').get()).data()!;
    expect(saved).toMatchObject({ status: 'sent', delivery: [{ channel: 'onesignal', sent: 1, failed: 0, message_id: 'm-7' }] });
  });
});

describe('the routes', () => {
  let w: World;
  beforeEach(() => {
    w = new World();
  });

  it('tells a device its channel without any secret, and keeps the list of messages for the administrator', async () => {
    const patient = w.user('patient');
    const admin = w.user('admin');
    expect((await w.call('get', '/notifications/push-config', patient)).body).toEqual({ onesignal: null, vapid_public_key: null });
    Object.assign(w.deps.env, env);
    const config = await w.call('get', '/notifications/push-config', patient);
    expect(config.body.onesignal.app_id).toBe(env.ONESIGNAL_APP_ID);
    expect(config.body.onesignal.external_id).toMatch(/^[0-9a-f]{32}$/);
    expect(config.text).not.toContain(env.ONESIGNAL_REST_API_KEY);
    expect(config.text).not.toContain(env.VAPID_PRIVATE_KEY);

    expect((await w.call('put', '/notifications/push-tokens', patient, { token: PHONE, platform: 'android', fallback: 'firebase-token-of-the-phone' })).status).toBe(200);
    expect((await w.call('put', '/notifications/push-tokens', patient, { token: browser('https://127.0.0.1/x'), platform: 'web' })).status).toBe(422);

    await enqueueOutboxNotification(w.deps.db!, { user_id: patient, channel: 'push', template: 'rx_issued', payload: {} });
    expect((await w.call('get', '/admin/notifications', patient)).status).toBe(403);
    const list = await w.call('get', '/admin/notifications', admin);
    expect(list.body.channels).toMatchObject({ onesignal: true, webpush: true, sms: false });
    expect(AdminNotificationsResponseSchema.parse(list.body).data[0]).toMatchObject({ status: 'pending', delivery: [], title: { en: 'New prescription' } });
    expect(list.text).not.toContain(patient);
  });
});
