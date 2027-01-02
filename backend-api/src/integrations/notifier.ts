import { aad, type FieldCipher } from '../security/crypto/field-cipher.js';
import type { Firestore } from 'firebase-admin/firestore';
import { getApps } from 'firebase-admin/app';
import { getMessaging } from 'firebase-admin/messaging';
import type { PreferencesDto } from '@smarthealth/contracts';
import type { Logger } from 'pino';
import type { AppEnv } from '../config/env.js';
import { COLLECTIONS, type PushTokenDoc, type UserDoc } from '../firebase/firestore-types.js';
import { cairoTime } from '../shared/cairo-time.js';
import { renderCopy, routeOf, type Locale } from './notification-catalog.js';
import { createPushSender, type ChannelResult } from './push-channels.js';
import type { RedisClientLike } from './redis.js';

export interface NotificationDispatchItem {
  id: string;
  user_id: string;
  channel: 'push' | 'sms' | 'email' | 'in_app';
  template: string;
  payload: Record<string, unknown>;
}

export interface NotifierPort {
  /** What happened on each channel, for the administrator. Nothing for messages that go nowhere. */
  send(item: NotificationDispatchItem): Promise<ChannelResult[] | void>;
}

export interface PushMessage {
  title: string;
  body: string;
  data: Record<string, string>;
}

export interface PushSender {
  /** Returns the addresses that are gone for good, so they can be removed, and what each channel did. */
  sendToTokens(tokens: string[], message: PushMessage, fallbacks?: ReadonlyMap<string, string>): Promise<{ invalidTokens: string[]; results?: ChannelResult[] }>;
}

export interface SmsSender {
  send(toE164: string, message: string): Promise<void>;
}

export function renderOtpSms(rxNumber: string, otp: string, locale: Locale): string {
  return locale === 'ar'
    ? `سمارت هيلث: كود صرف الروشتة ${rxNumber} هو ${otp}. ادّيه للصيدلي بس، وبيخلص بعد 5 دقايق.`
    : `SmartHealth: your dispense code for ${rxNumber} is ${otp}. Share it only with the pharmacist. It expires in 5 minutes.`;
}

/**
 * Asks FCM to check a message without sending it, so a switched-off API or a revoked key shows up on
 * the health page before a patient misses something. The answer is kept for ten minutes.
 */
let pushState: { at: number; state: 'ok' | 'down' } | null = null;
export async function pushServiceState(
  env: Pick<AppEnv, 'FCM_ENABLED' | 'FIREBASE_PROJECT_ID'>,
): Promise<{ state: 'ok' | 'down' | 'off'; detail: string | null }> {
  const app = getApps()[0];
  // Firebase treats `demo-` projects as local ones: there is no FCM behind them.
  if (env.FCM_ENABLED === false || !app || env.FIREBASE_PROJECT_ID?.startsWith('demo-')) {
    return { state: 'off', detail: 'not_configured' };
  }
  if (!pushState || Date.now() - pushState.at > 600_000) {
    const state = await getMessaging(app)
      .send({ topic: 'health-check', data: { probe: '1' } }, true)
      .then(() => 'ok' as const)
      .catch(() => 'down' as const);
    pushState = { at: Date.now(), state };
  }
  return { state: pushState.state, detail: pushState.state === 'ok' ? null : 'rejected' };
}

/** Default push transport: FCM through the Firebase Admin app the API already initialised. */
export function createFcmPushSender(logger: Logger): PushSender {
  return {
    async sendToTokens(tokens, message) {
      const app = getApps()[0];
      if (!app || tokens.length === 0) return { invalidTokens: [] };
      const result = await getMessaging(app).sendEachForMulticast({
        tokens,
        notification: { title: message.title, body: message.body },
        data: message.data,
        android: { priority: 'high', notification: { channelId: 'smarthealth' } },
        apns: { payload: { aps: { sound: 'default' } } },
        // The browser drops the message if it cannot be shown within a day.
        webpush: { headers: { Urgency: 'high', TTL: '86400' } },
      });
      const invalidTokens: string[] = [];
      result.responses.forEach((r, i) => {
        const code = r.error?.code ?? '';
        if (
          code === 'messaging/registration-token-not-registered' ||
          code === 'messaging/invalid-registration-token'
        ) {
          invalidTokens.push(tokens[i]!);
        } else if (r.error) {
          logger.warn({ code }, 'FCM delivery failed for one device');
        }
      });
      return { invalidTokens, results: [{ channel: 'fcm', sent: result.successCount, failed: result.failureCount }] };
    },
  };
}

/** SMS transport selected by `SMS_PROVIDER` (`twilio` | `webhook`). Returns null when none is configured. */
export function createSmsSender(
  env: Pick<
    AppEnv,
    'SMS_PROVIDER' | 'TWILIO_ACCOUNT_SID' | 'TWILIO_AUTH_TOKEN' | 'TWILIO_FROM' | 'SMS_WEBHOOK_URL' | 'SMS_WEBHOOK_TOKEN'
  >,
  fetchImpl: typeof fetch = fetch,
): SmsSender | null {
  if (env.SMS_PROVIDER === 'twilio' && env.TWILIO_ACCOUNT_SID && env.TWILIO_AUTH_TOKEN && env.TWILIO_FROM) {
    const sid = env.TWILIO_ACCOUNT_SID;
    const auth = Buffer.from(`${sid}:${env.TWILIO_AUTH_TOKEN}`).toString('base64');
    const from = env.TWILIO_FROM;
    return {
      async send(to, message) {
        const res = await fetchImpl(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
          method: 'POST',
          headers: { Authorization: `Basic ${auth}`, 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({ To: to, From: from, Body: message }).toString(),
        });
        if (!res.ok) throw new Error(`sms_provider_http_${res.status}`);
      },
    };
  }
  if (env.SMS_PROVIDER === 'webhook' && env.SMS_WEBHOOK_URL) {
    const url = env.SMS_WEBHOOK_URL;
    const token = env.SMS_WEBHOOK_TOKEN;
    return {
      async send(to, message) {
        const res = await fetchImpl(url, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify({ to, message }),
        });
        if (!res.ok) throw new Error(`sms_provider_http_${res.status}`);
      },
    };
  }
  return null;
}

/**
 * The user's own switches. They silence the phone only: every notification stays in the inbox. Someone opening the
 * file in an emergency is a security warning, so quiet hours do not hold it back.
 */
export function wantsPush(notify: PreferencesDto['notify'], template: string, now = new Date()): boolean {
  if (template.startsWith('emergency_')) return notify.emergency;
  if (template.startsWith('medication_') && !notify.medicines) return false;
  if (/^(appointment|follow_up)_/.test(template) && !notify.visits) return false;
  const { on, from, to } = notify.quiet;
  if (!on || from === to) return true;
  const time = cairoTime(now);
  return from < to ? time < from || time >= to : time < from && time >= to;
}

/** True when the alarms planned on the device already cover this reminder. */
function ringsByItself(device: PushTokenDoc, item: NotificationDispatchItem): boolean {
  const own = device.own_reminders;
  const { plan_changed_at, due_at } = item.payload;
  if (item.template !== 'medication_reminder' || !own) return false;
  return typeof plan_changed_at === 'string' && plan_changed_at <= own.at && typeof due_at === 'string' && due_at <= own.until;
}

export interface NotifierDeps {
  logger: Logger;
  env: Pick<AppEnv, 'FCM_ENABLED' | 'PORTAL_URL' | 'ONESIGNAL_APP_ID' | 'ONESIGNAL_REST_API_KEY' | 'VAPID_PUBLIC_KEY' | 'VAPID_PRIVATE_KEY'> &
    Parameters<typeof createSmsSender>[0];
  db: Firestore | null;
  redis: Pick<RedisClientLike, 'get'>;
  fieldCipher: Pick<FieldCipher, 'decrypt'>;
  /** Test seams; production uses FCM and the env-selected SMS provider. */
  pushSender?: PushSender;
  smsSender?: SmsSender | null;
}

/**
 * Delivers outbox notifications. A throw makes the outbox worker retry (up to 5 attempts, then
 * `failed`), so permanent "nothing to do" cases (user has no push device, OTP expired) return normally.
 */
export function createNotifier(deps: NotifierDeps): NotifierPort {
  const { logger, db } = deps;
  const pushSender = deps.pushSender ?? createPushSender(deps.env, logger);
  const smsSender = deps.smsSender !== undefined ? deps.smsSender : createSmsSender(deps.env);

  async function loadUser(userId: string): Promise<UserDoc | null> {
    if (!db) return null;
    const snap = await db.collection(COLLECTIONS.users).doc(userId).get();
    return snap.exists ? (snap.data() as UserDoc) : null;
  }

  async function sendPush(item: NotificationDispatchItem): Promise<ChannelResult[] | void> {
    if (!db || deps.env.FCM_ENABLED === false) {
      logger.info({ notification_id: item.id, template: item.template }, 'Push skipped (disabled or no database)');
      return;
    }
    const user = await loadUser(item.user_id);
    if (user?.preferences && !wantsPush(user.preferences.notify, item.template)) {
      logger.info({ notification_id: item.id, template: item.template }, 'Push skipped (the user switched it off or it is quiet time)');
      return;
    }
    const locale: Locale = user?.preferred_locale ?? 'ar';
    const [devices, pushTokens] = await Promise.all([
      db.collection(COLLECTIONS.devices).where('user_id', '==', item.user_id).get(),
      db.collection(COLLECTIONS.pushTokens).where('user_id', '==', item.user_id).get(),
    ]);
    const tokens = new Set<string>();
    const fallbacks = new Map<string, string>();
    for (const d of devices.docs) {
      const row = d.data() as { fcm_token?: string | null; revoked_at?: string | null };
      if (row.fcm_token && !row.revoked_at) tokens.add(row.fcm_token);
    }
    for (const d of pushTokens.docs) {
      const row = d.data() as PushTokenDoc;
      if (ringsByItself(row, item)) continue;
      tokens.add(row.token);
      if (row.fallback) fallbacks.set(row.token, row.fallback);
    }
    if (tokens.size === 0) {
      logger.info({ notification_id: item.id, template: item.template }, 'No push-capable device for user');
      return;
    }
    const route = routeOf(item.template);
    const { invalidTokens, results } = await pushSender.sendToTokens([...tokens], {
      ...renderCopy(item.template, locale),
      // `notification` makes the system show it when the app is closed; `data` tells the app where to go.
      data: {
        template: item.template,
        notification_id: item.id,
        route_web: route.web,
        route_mobile: route.mobile,
        icon: `${deps.env.PORTAL_URL}${user?.role ? `/brand/roles/${user.role}.png` : '/icon-192.png'}`,
      },
    }, fallbacks);
    const dead = new Set(invalidTokens);
    await Promise.all([
      ...devices.docs
        .filter((d) => dead.has(String(d.data().fcm_token)))
        .map((d) => d.ref.set({ fcm_token: null }, { merge: true })),
      ...pushTokens.docs.filter((d) => dead.has((d.data() as PushTokenDoc).token)).map((d) => d.ref.delete()),
    ]);
    logger.info(
      { notification_id: item.id, template: item.template, devices: tokens.size },
      'Push notification delivered without PHI payload',
    );
    return results;
  }

  async function sendSms(item: NotificationDispatchItem): Promise<void> {
    if (!smsSender) {
      // Fail loudly (retry → failed) instead of pretending the patient received their OTP.
      throw new Error('sms_provider_not_configured');
    }
    const user = await loadUser(item.user_id);
    const phone = user?.phone_enc
      ? deps.fieldCipher.decrypt(user.phone_enc, aad('users', 'phone_enc', user.id))
      : user?.phone;
    if (!user || !phone) {
      logger.warn({ notification_id: item.id }, 'SMS skipped: user has no phone number');
      return;
    }
    const locale: Locale = user.preferred_locale ?? 'ar';
    let message: string;
    if (item.template === 'rx_dispense_otp') {
      const otpRequestId = String(item.payload.otp_request_id ?? '');
      const stored = otpRequestId ? await deps.redis.get(`rx:otp:${otpRequestId}`) : null;
      const parsed = stored ? (JSON.parse(stored) as { otp?: string }) : null;
      if (!parsed?.otp) {
        logger.info({ notification_id: item.id }, 'OTP expired or consumed before delivery; not sending');
        return;
      }
      message = renderOtpSms(String(item.payload.rx_number ?? ''), parsed.otp, locale);
    } else {
      const copy = renderCopy(item.template, locale);
      message = `${copy.title}: ${copy.body}`;
    }
    await smsSender.send(phone, message);
    logger.info({ notification_id: item.id, template: item.template }, 'SMS delivered');
  }

  return {
    async send(item) {
      if (item.channel === 'push') return sendPush(item);
      if (item.channel === 'sms') return sendSms(item);
      // `in_app`: the inbox entry was written together with this event, so nothing is left to send.
    },
  };
}

export { renderCopy } from './notification-catalog.js';
