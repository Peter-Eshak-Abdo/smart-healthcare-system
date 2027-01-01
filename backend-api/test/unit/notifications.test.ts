import { existsSync, readdirSync, readFileSync } from 'node:fs';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { COLLECTIONS, type NotificationDoc, type PushTokenDoc } from '../../src/firebase/firestore-types.js';
import { enqueueOutboxNotification } from '../../src/firebase/firestore-helpers.js';
import { describe as describeTemplate, NOTIFICATION_TEMPLATES } from '../../src/integrations/notification-catalog.js';
import { createNotifier, type PushMessage } from '../../src/integrations/notifier.js';
import { processOutboxBatch } from '../../src/workers/outbox.js';
import { CLINIC, World } from '../helpers/world.js';

const TOKEN = 'fcm-token-of-a-shared-browser-0001';

describe('notifications', () => {
  let w: World;
  const send = (user_id: string, template: string) =>
    enqueueOutboxNotification(w.db.asFirestore(), { user_id, channel: 'push', template, payload: {} });
  const inbox = (user: string) =>
    w.db.rows<NotificationDoc>(COLLECTIONS.notifications).filter((n) => n.user_id === user).map((n) => n.template);
  const tokens = () => w.db.rows<PushTokenDoc>(COLLECTIONS.pushTokens);
  const link = (user: string, token = TOKEN) =>
    w.call('put', '/notifications/push-tokens', user, { token, platform: 'web' });

  beforeEach(() => {
    w = new World();
  });

  it('fills the inbox in both languages, counts unread ones and marks them as read', async () => {
    const [me, other] = [w.patient(), w.patient()];
    await send(me, 'rx_issued');
    await send(me, 'emergency_break_glass');
    await send(other, 'appointment_booked');

    const res = await w.call('get', '/notifications', me);
    expect(res.status).toBe(200);
    expect(res.body.unread_count).toBe(2);
    expect(res.body.data).toHaveLength(2);
    const rx = res.body.data.find((n: { template: string }) => n.template === 'rx_issued');
    expect(rx).toMatchObject({
      title: { ar: 'روشتة جديدة', en: 'New prescription' },
      route: { web: '/patient/prescriptions', mobile: '/p/history' },
      urgent: false,
      read_at: null,
    });

    expect((await w.call('post', '/notifications/read', me, { ids: [rx.id] })).body).toEqual({ unread_count: 1 });
    // Another user's id is ignored without a hint that it exists.
    await w.call('post', '/notifications/read', other, { ids: [res.body.data[0].id, res.body.data[1].id] });
    expect((await w.call('get', '/notifications/unread-count', me)).body).toEqual({ unread_count: 1 });
    expect((await w.call('post', '/notifications/read', me, {})).body).toEqual({ unread_count: 0 });
    expect((await w.call('get', '/notifications/unread-count', other)).body).toEqual({ unread_count: 1 });
  });

  it('never puts a one-time code into the inbox', async () => {
    const me = w.patient();
    await enqueueOutboxNotification(w.db.asFirestore(), { user_id: me, channel: 'sms', template: 'rx_dispense_otp', payload: {} });
    expect(inbox(me)).toEqual([]);
    expect(w.db.rows(COLLECTIONS.outboxEvents)).toHaveLength(1);
  });

  it('needs a signed-in user before a browser can be linked', async () => {
    const res = await request(w.app).put('/v1/notifications/push-tokens').send({ token: TOKEN, platform: 'web' });
    expect(res.status).toBe(401);
    expect(tokens()).toEqual([]);
  });

  it('gives a shared browser to the person who signed in last', async () => {
    const [first, second] = [w.patient(), w.patient()];
    const { id } = (await link(first)).body;
    expect((await link(second)).body.id).toBe(id);
    expect(tokens().map((t) => t.user_id)).toEqual([second]);
    // The first person can no longer unlink it, and gets the same answer as for an unknown one.
    expect((await w.call('delete', `/notifications/push-tokens/${id}`, first)).status).toBe(204);
    expect(tokens()).toHaveLength(1);
    expect((await w.call('delete', `/notifications/push-tokens/${id}`, second)).status).toBe(204);
    expect(tokens()).toEqual([]);
  });

  it('unlinks every device on sign-out, also one registered for biometrics', async () => {
    const [me, other] = [w.patient(), w.patient()];
    await link(me);
    await link(other, `${TOKEN}-other`);
    w.db.seed(COLLECTIONS.devices, 'phone', { user_id: me, fcm_token: 'tok', revoked_at: null });
    expect((await w.call('post', '/auth/logout', me)).status).toBe(204);
    expect(tokens().map((t) => t.user_id)).toEqual([other]);
    expect(w.db.row(COLLECTIONS.devices, 'phone')).toMatchObject({ fcm_token: null });
  });

  it('sends one push with text and a place to go, and forgets dead tokens', async () => {
    const me = w.patient();
    await link(me);
    await link(me, `${TOKEN}-dead`);
    const sent: Array<{ tokens: string[]; message: PushMessage }> = [];
    const notifier = createNotifier({
      ...w.deps,
      pushSender: {
        sendToTokens: async (to, message) => {
          sent.push({ tokens: to, message });
          return { invalidTokens: [`${TOKEN}-dead`] };
        },
      },
    });
    await send(me, 'rx_issued');
    await processOutboxBatch(w.db.asFirestore(), notifier, w.deps.logger);
    expect(sent).toHaveLength(1);
    expect(sent[0]!.tokens).toHaveLength(2);
    expect(sent[0]!.message).toMatchObject({
      title: 'New prescription',
      data: { template: 'rx_issued', route_web: '/patient/prescriptions', route_mobile: '/p/history' },
    });
    // The push and the inbox entry share their id, so opening the push can mark the entry as read.
    expect(sent[0]!.message.data.notification_id).toBe(w.db.rows<NotificationDoc>(COLLECTIONS.notifications)[0]!.id);
    expect(tokens().map((t) => t.token)).toEqual([TOKEN]);
  });

  it('tells staff about the licence decision, but not when nothing changed', async () => {
    const admin = w.user('admin');
    const doctor = w.user('doctor');
    w.db.seed(COLLECTIONS.practitioners, doctor, { license_status: 'pending', facility_ids: [CLINIC] });
    const set = (license_status: string) =>
      w.call('patch', `/admin/practitioners/${doctor}/license`, admin, { license_status, reason: 'Checked with the syndicate' });
    expect((await set('verified')).status).toBe(200);
    await set('verified');
    await set('suspended');
    expect(inbox(doctor)).toEqual(['account_approved', 'account_licence_changed']);
  });

  it('opens pages that exist in both apps', () => {
    const app = readFileSync(new URL('../../../mobile-app/lib/app.dart', import.meta.url), 'utf8');
    const pages = new URL('../../../web-admin/app/%5Blocale%5D/', import.meta.url);
    const groups = readdirSync(pages).filter((d) => d.startsWith('('));
    for (const template of NOTIFICATION_TEMPLATES) {
      const { route, title, body } = describeTemplate(template);
      if (route.mobile !== '/') expect(app, template).toContain(`path: '${route.mobile}'`);
      if (route.web !== '/') expect(groups.some((g) => existsSync(new URL(`${g}${route.web}/page.tsx`, pages))), `${template}: ${route.web}`).toBe(true);
      expect([title.ar, title.en, body.ar, body.en].every(Boolean), template).toBe(true);
    }
  });

  it('has a text for every template the code sends', () => {
    const used = new Set<string>();
    const dir = new URL('../../src/', import.meta.url);
    for (const f of ['modules/appointments', 'modules/prescriptions', 'modules/pharmacy', 'modules/emergency', 'modules/doctor', 'modules/admin', 'modules/clinic', 'modules/commerce']) {
      const src = readFileSync(new URL(`${f}/routes.ts`, dir), 'utf8');
      for (const [, t] of src.matchAll(/template:[^\n]*?'([a-z_]+)'(?=,|\s)/g)) used.add(t!);
    }
    for (const [file, re] of [['modules/commerce/orders.ts', /'(order_[a-z_]+)'/g], ['modules/payments/service.ts', /[A-Z]: '(payment_[a-z_]+)'/g]] as const) {
      for (const [, t] of readFileSync(new URL(file, dir), 'utf8').matchAll(re)) used.add(t!);
    }
    used.delete('rx_dispense_otp'); // SMS only, with its own text
    used.delete('verified');
    used.delete('order_changed'); // an error detail, not a message
    expect(used.size).toBeGreaterThan(8);
    expect([...used].filter((t) => !NOTIFICATION_TEMPLATES.includes(t))).toEqual([]);
  });
});
