import { describe, expect, it, vi } from 'vitest';
import { COLLECTIONS } from '../../src/firebase/firestore-types.js';
import {
  createNotifier,
  createSmsSender,
  renderCopy,
  renderOtpSms,
  type NotificationDispatchItem,
  type PushMessage, wantsPush } from '../../src/integrations/notifier.js';
import { InMemoryRedis } from '../../src/integrations/redis.js';
import { createFieldCipher } from '../../src/security/crypto/field-cipher.js';
import { createKeyring } from '../../src/security/crypto/keyring.js';
import { createLogger } from '../../src/shared/logger.js';
import { FakeDb } from '../helpers/fake-db.js';
import { createTestEnv } from '../helpers/keys.js';

const logger = createLogger('silent');
const fieldCipher = createFieldCipher(createKeyring(createTestEnv()));
const baseEnv = {
  PORTAL_URL: 'https://portal.test',
  FCM_ENABLED: true,
  SMS_PROVIDER: 'none' as const,
  TWILIO_ACCOUNT_SID: undefined,
  TWILIO_AUTH_TOKEN: undefined,
  TWILIO_FROM: undefined,
  SMS_WEBHOOK_URL: undefined,
  SMS_WEBHOOK_TOKEN: undefined,
};

function item(over: Partial<NotificationDispatchItem>): NotificationDispatchItem {
  return { id: 'n1', user_id: 'u1', channel: 'push', template: 'rx_dispensed', payload: {}, ...over };
}

function world() {
  const db = new FakeDb()
    .seed(COLLECTIONS.users, 'u1', { phone: '+201001234567', preferred_locale: 'ar' })
    .seed(COLLECTIONS.users, 'u2', { phone: null, preferred_locale: 'en' })
    .seed(COLLECTIONS.devices, 'd1', { user_id: 'u1', fcm_token: 'tok-live-aaaaaaaaaaaa', revoked_at: null })
    .seed(COLLECTIONS.devices, 'd2', { user_id: 'u1', fcm_token: 'tok-revoked-bbbbbbbbb', revoked_at: '2026-01-01T00:00:00Z' })
    .seed(COLLECTIONS.devices, 'd3', { user_id: 'u1', fcm_token: null, revoked_at: null });
  return { db, redis: new InMemoryRedis() };
}

describe('#22 push notifications (FCM)', () => {
  it('sends localized, PHI-free copy only to live devices that have a token', async () => {
    const { db, redis } = world();
    const sent: Array<{ tokens: string[]; msg: PushMessage }> = [];
    const notifier = createNotifier({
      fieldCipher,
      logger,
      env: baseEnv,
      db: db.asFirestore(),
      redis,
      pushSender: {
        sendToTokens: async (tokens, msg) => {
          sent.push({ tokens, msg });
          return { invalidTokens: [] };
        },
      },
    });
    await notifier.send(item({ template: 'emergency_break_glass' }));
    expect(sent).toHaveLength(1);
    expect(sent[0]!.tokens).toEqual(['tok-live-aaaaaaaaaaaa']);
    expect(sent[0]!.msg.title).toBe(renderCopy('emergency_break_glass', 'ar').title);
    expect(sent[0]!.msg.data).toEqual({
      template: 'emergency_break_glass',
      notification_id: 'n1',
      route_web: '/patient/access',
      route_mobile: '/p/profile',
        icon: 'https://portal.test/icon-192.png',
    });
    expect(JSON.stringify(sent[0]!.msg)).not.toMatch(/mona|penicillin|rx-/i);
  });

  it('leaves an app out of the medicine reminders it has planned itself, and only those', async () => {
    const { db, redis } = world();
    db.seed(COLLECTIONS.pushTokens, 'app', { user_id: 'u1', token: 'tok-app', platform: 'android', own_reminders: { at: '2026-05-02T08:00:00.000Z', until: '2026-05-09T08:00:00.000Z' } });
    db.seed(COLLECTIONS.pushTokens, 'web', { user_id: 'u1', token: 'tok-web', platform: 'web', own_reminders: null });
    const sendToTokens = vi.fn<(tokens: string[]) => Promise<{ invalidTokens: string[] }>>(async () => ({ invalidTokens: [] }));
    const notifier = createNotifier({ fieldCipher, logger, env: baseEnv, db: db.asFirestore(), redis, pushSender: { sendToTokens } });
    const remind = (plan_changed_at: string, due_at: string) =>
      notifier.send(item({ template: 'medication_reminder', payload: { schedule_id: 's1', due_at, plan_changed_at } }));
    await remind('2026-05-01T00:00:00.000Z', '2026-05-03T08:00:00.000Z');
    await remind('2026-05-02T09:00:00.000Z', '2026-05-03T08:00:00.000Z'); // the times were changed elsewhere afterwards
    await remind('2026-05-01T00:00:00.000Z', '2026-05-20T08:00:00.000Z'); // the app was not opened for weeks
    await notifier.send(item({ template: 'rx_dispensed' }));
    expect(sendToTokens.mock.calls.map(([tokens]) => tokens)).toEqual([
      ['tok-live-aaaaaaaaaaaa', 'tok-web'],
      ...Array.from({ length: 3 }, () => ['tok-live-aaaaaaaaaaaa', 'tok-app', 'tok-web']),
    ]);
  });

  it('does nothing (and does not throw) when the user has no push-capable device', async () => {
    const { db, redis } = world();
    const pushSender = { sendToTokens: vi.fn(async () => ({ invalidTokens: [] })) };
    const notifier = createNotifier({ fieldCipher, logger, env: baseEnv, db: db.asFirestore(), redis, pushSender });
    await expect(notifier.send(item({ user_id: 'u2' }))).resolves.toBeUndefined();
    expect(pushSender.sendToTokens).not.toHaveBeenCalled();
  });

  it('prunes tokens FCM reports as invalid', async () => {
    const { db, redis } = world();
    const notifier = createNotifier({
      fieldCipher,
      logger,
      env: baseEnv,
      db: db.asFirestore(),
      redis,
      pushSender: { sendToTokens: async () => ({ invalidTokens: ['tok-live-aaaaaaaaaaaa'] }) },
    });
    await notifier.send(item({}));
    expect(db.data.get(COLLECTIONS.devices)!.get('d1')!.fcm_token).toBeNull();
  });

  it('can be switched off with FCM_ENABLED=false', async () => {
    const { db, redis } = world();
    const pushSender = { sendToTokens: vi.fn(async () => ({ invalidTokens: [] })) };
    const notifier = createNotifier({ fieldCipher, logger, env: { ...baseEnv, FCM_ENABLED: false }, db: db.asFirestore(), redis, pushSender });
    await notifier.send(item({}));
    expect(pushSender.sendToTokens).not.toHaveBeenCalled();
  });
});

describe('#22 SMS delivery (dispense OTP)', () => {
  it('reads the OTP from Redis and texts it to the patient in their language', async () => {
    const { db, redis } = world();
    await redis.set('rx:otp:req-1', JSON.stringify({ otp: '482913', rxId: 'rx' }), 'EX', 300);
    const smsSender = { send: vi.fn(async () => undefined) };
    const notifier = createNotifier({ fieldCipher, logger, env: baseEnv, db: db.asFirestore(), redis, smsSender });
    await notifier.send(
      item({ channel: 'sms', template: 'rx_dispense_otp', payload: { rx_number: 'RX-2026-000123', otp_request_id: 'req-1' } }),
    );
    expect(smsSender.send).toHaveBeenCalledWith('+201001234567', renderOtpSms('RX-2026-000123', '482913', 'ar'));
    expect(renderOtpSms('RX-2026-000123', '482913', 'ar')).toContain('482913');
  });

  it('does not send when the OTP already expired or was consumed', async () => {
    const { db, redis } = world();
    const smsSender = { send: vi.fn(async () => undefined) };
    const notifier = createNotifier({ fieldCipher, logger, env: baseEnv, db: db.asFirestore(), redis, smsSender });
    await notifier.send(item({ channel: 'sms', template: 'rx_dispense_otp', payload: { otp_request_id: 'gone' } }));
    expect(smsSender.send).not.toHaveBeenCalled();
  });

  it('throws (so the outbox retries and finally marks it failed) when no SMS provider is configured', async () => {
    const { db, redis } = world();
    const notifier = createNotifier({ fieldCipher, logger, env: baseEnv, db: db.asFirestore(), redis });
    await expect(
      notifier.send(item({ channel: 'sms', template: 'rx_dispense_otp', payload: { otp_request_id: 'x' } })),
    ).rejects.toThrow('sms_provider_not_configured');
  });

  it('skips users without a phone number', async () => {
    const { db, redis } = world();
    const smsSender = { send: vi.fn(async () => undefined) };
    const notifier = createNotifier({ fieldCipher, logger, env: baseEnv, db: db.asFirestore(), redis, smsSender });
    await notifier.send(item({ user_id: 'u2', channel: 'sms', template: 'rx_dispense_otp', payload: { otp_request_id: 'x' } }));
    expect(smsSender.send).not.toHaveBeenCalled();
  });
});

describe('#22 SMS providers', () => {
  it('twilio: posts a form-encoded message with Basic auth', async () => {
    const fetchImpl = vi.fn(async () => new Response('{}', { status: 201 }));
    const sender = createSmsSender(
      { ...baseEnv, SMS_PROVIDER: 'twilio', TWILIO_ACCOUNT_SID: 'ACtest0000000000', TWILIO_AUTH_TOKEN: 'secret-token-12', TWILIO_FROM: '+15005550006' },
      fetchImpl as unknown as typeof fetch,
    )!;
    await sender.send('+201001234567', 'hello');
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://api.twilio.com/2010-04-01/Accounts/ACtest0000000000/Messages.json');
    expect((init.headers as Record<string, string>).Authorization).toMatch(/^Basic /);
    expect(String(init.body)).toContain('To=%2B201001234567');
    expect(String(init.body)).toContain('Body=hello');
  });

  it('webhook: posts JSON with a bearer token and surfaces HTTP failures', async () => {
    const ok = vi.fn(async () => new Response('{}', { status: 200 }));
    const env = { ...baseEnv, SMS_PROVIDER: 'webhook' as const, SMS_WEBHOOK_URL: 'https://sms.example.test/send', SMS_WEBHOOK_TOKEN: 'tok-12345678' };
    await createSmsSender(env, ok as unknown as typeof fetch)!.send('+201001234567', 'hi');
    const [, init] = ok.mock.calls[0] as unknown as [string, RequestInit];
    expect(JSON.parse(String(init.body))).toEqual({ to: '+201001234567', message: 'hi' });
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer tok-12345678');

    const bad = vi.fn(async () => new Response('no', { status: 502 }));
    await expect(createSmsSender(env, bad as unknown as typeof fetch)!.send('+20100', 'x')).rejects.toThrow('sms_provider_http_502');
  });

  it('returns null when SMS_PROVIDER is none or credentials are incomplete', () => {
    expect(createSmsSender(baseEnv)).toBeNull();
    expect(createSmsSender({ ...baseEnv, SMS_PROVIDER: 'twilio', TWILIO_ACCOUNT_SID: 'ACtest0000000000' })).toBeNull();
  });
});

describe('the switches of the user', () => {
  const notify = { medicines: true, visits: true, emergency: true, quiet: { on: true, from: '22:00', to: '07:00' } };
  const night = new Date('2026-01-10T22:30:00.000Z'); // 00:30 in Cairo
  const noon = new Date('2026-01-10T10:00:00.000Z');

  it('hold reminders back during quiet hours, over midnight too, but never a security warning', () => {
    expect(wantsPush(notify, 'medication_reminder', night)).toBe(false);
    expect(wantsPush(notify, 'medication_reminder', noon)).toBe(true);
    expect(wantsPush(notify, 'emergency_break_glass', night)).toBe(true);
  });

  it('silence one kind of notification and leave the others', () => {
    const off = { ...notify, medicines: false };
    expect(wantsPush(off, 'medication_reminder', noon)).toBe(false);
    expect(wantsPush(off, 'appointment_reminder', noon)).toBe(true);
    expect(wantsPush({ ...notify, emergency: false }, 'emergency_break_glass', noon)).toBe(false);
  });
});
