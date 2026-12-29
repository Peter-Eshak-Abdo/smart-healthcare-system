import { aad, type FieldCipher } from '../security/crypto/field-cipher.js';
import type { Firestore } from 'firebase-admin/firestore';
import { getApps } from 'firebase-admin/app';
import { getMessaging } from 'firebase-admin/messaging';
import type { Logger } from 'pino';
import type { AppEnv } from '../config/env.js';
import { COLLECTIONS, type UserDoc } from '../firebase/firestore-types.js';
import type { RedisClientLike } from './redis.js';

export interface NotificationDispatchItem {
  id: string;
  user_id: string;
  channel: 'push' | 'sms' | 'email' | 'in_app';
  template: string;
  payload: Record<string, unknown>;
}

export interface NotifierPort {
  send(item: NotificationDispatchItem): Promise<void>;
}

export interface PushMessage {
  title: string;
  body: string;
  data: Record<string, string>;
}

export interface PushSender {
  /** Returns the tokens FCM reported as permanently invalid, so they can be pruned. */
  sendToTokens(tokens: string[], message: PushMessage): Promise<{ invalidTokens: string[] }>;
}

export interface SmsSender {
  send(toE164: string, message: string): Promise<void>;
}

type Locale = 'ar' | 'en';

/**
 * Push/SMS copy never contains PHI: no names, diagnoses, drugs or doses. The only secret ever sent
 * is the one-time dispense code the patient has to read out to the pharmacist.
 */
const COPY: Record<string, Record<Locale, { title: string; body: string }>> = {
  emergency_break_glass: {
    ar: { title: 'تنبيه أمان', body: 'تم الاطلاع على ملفك الطبي في حالة طوارئ. افتح سمارت هيلث للتفاصيل.' },
    en: { title: 'Security alert', body: 'Your medical profile was accessed in an emergency. Open SmartHealth for details.' },
  },
  emergency_profile_accessed: {
    ar: { title: 'تنبيه أمان', body: 'تم الاطلاع على ملفك الطبي للطوارئ. افتح سمارت هيلث للتفاصيل.' },
    en: { title: 'Security alert', body: 'Your emergency medical profile was accessed. Open SmartHealth for details.' },
  },
  rx_dispensed: {
    ar: { title: 'الروشتة اتصرفت', body: 'روشتتك اتصرفت. افتح سمارت هيلث للتفاصيل.' },
    en: { title: 'Prescription dispensed', body: 'Your prescription has been dispensed. Open SmartHealth for details.' },
  },
  doctor_grant_activated: {
    ar: { title: 'إذن وصول جديد', body: 'دكتور فتح ملفك بإذن منك. افتح سمارت هيلث لو مش انت اللي وافقت.' },
    en: { title: 'New access grant', body: 'A doctor access grant was activated on your account.' },
  },
  access_grant_created: {
    ar: { title: 'إذن وصول جديد', body: 'تم تفعيل إذن وصول لدكتور على حسابك.' },
    en: { title: 'New access grant', body: 'A doctor access grant was activated on your SmartHealth account.' },
  },
  appointment_booked: {
    ar: { title: 'الحجز اتأكد', body: 'ميعاد الكشف اتحجز. افتح سمارت هيلث للتفاصيل.' },
    en: { title: 'Appointment booked', body: 'Your appointment is confirmed. Open SmartHealth for details.' },
  },
  appointment_reminder: {
    ar: { title: 'ميعادك قرّب', body: 'عندك كشف قريب. افتح سمارت هيلث للتفاصيل.' },
    en: { title: 'Upcoming appointment', body: 'You have an appointment soon. Open SmartHealth for details.' },
  },
  medication_reminder: {
    ar: { title: 'ميعاد الدواء', body: 'جه ميعاد جرعتك. افتح سمارت هيلث عشان تشوفها وتسجلها.' },
    en: { title: 'Medicine time', body: 'A dose is due. Open SmartHealth to see it and mark it.' },
  },
  appointment_cancelled_by_clinic: {
    ar: { title: 'الحجز اتلغى', body: 'العيادة لغت ميعادك. افتح سمارت هيلث واحجز ميعاد تاني.' },
    en: { title: 'Appointment cancelled', body: 'The clinic cancelled your appointment. Open SmartHealth to book another.' },
  },
};

const FALLBACK_COPY: Record<Locale, { title: string; body: string }> = {
  ar: { title: 'سمارت هيلث', body: 'عندك إشعار أمان جديد. افتح التطبيق.' },
  en: { title: 'SmartHealth', body: 'SmartHealth security notification' },
};

export function renderCopy(template: string, locale: Locale): { title: string; body: string } {
  return COPY[template]?.[locale] ?? FALLBACK_COPY[locale];
}

export function renderOtpSms(rxNumber: string, otp: string, locale: Locale): string {
  return locale === 'ar'
    ? `سمارت هيلث: كود صرف الروشتة ${rxNumber} هو ${otp}. ادّيه للصيدلي بس، وبيخلص بعد 5 دقايق.`
    : `SmartHealth: your dispense code for ${rxNumber} is ${otp}. Share it only with the pharmacist. It expires in 5 minutes.`;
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
        android: { priority: 'high' },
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
      return { invalidTokens };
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

export interface NotifierDeps {
  logger: Logger;
  env: Pick<AppEnv, 'FCM_ENABLED'> &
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
  const pushSender = deps.pushSender ?? createFcmPushSender(logger);
  const smsSender = deps.smsSender !== undefined ? deps.smsSender : createSmsSender(deps.env);

  async function loadUser(userId: string): Promise<UserDoc | null> {
    if (!db) return null;
    const snap = await db.collection(COLLECTIONS.users).doc(userId).get();
    return snap.exists ? (snap.data() as UserDoc) : null;
  }

  async function sendPush(item: NotificationDispatchItem): Promise<void> {
    if (!db || deps.env.FCM_ENABLED === false) {
      logger.info({ notification_id: item.id, template: item.template }, 'Push skipped (disabled or no database)');
      return;
    }
    const user = await loadUser(item.user_id);
    const locale: Locale = user?.preferred_locale ?? 'ar';
    const devSnap = await db.collection(COLLECTIONS.devices).where('user_id', '==', item.user_id).get();
    const targets = devSnap.docs
      .map((d) => ({ id: d.id, ...(d.data() as { fcm_token?: string; revoked_at?: string | null }) }))
      .filter((d) => typeof d.fcm_token === 'string' && d.fcm_token.length > 0 && !d.revoked_at);
    if (targets.length === 0) {
      logger.info({ notification_id: item.id, template: item.template }, 'No push-capable device for user');
      return;
    }
    const copy = renderCopy(item.template, locale);
    const { invalidTokens } = await pushSender.sendToTokens(
      targets.map((t) => t.fcm_token!),
      { ...copy, data: { template: item.template } },
    );
    for (const dead of targets.filter((t) => invalidTokens.includes(t.fcm_token!))) {
      await db.collection(COLLECTIONS.devices).doc(dead.id).set({ fcm_token: null }, { merge: true });
    }
    logger.info(
      { notification_id: item.id, template: item.template, devices: targets.length },
      'Push notification delivered without PHI payload',
    );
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
      logger.info(
        { notification_id: item.id, channel: item.channel, template: item.template },
        'Channel has no transport yet; marked delivered',
      );
    },
  };
}
