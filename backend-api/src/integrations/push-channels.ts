import type { Logger } from 'pino';
import * as webpush from 'web-push';
import type { AppEnv } from '../config/env.js';
import { createFcmPushSender, type PushMessage, type PushSender } from './notifier.js';

/** One device is linked through one channel only, so nobody gets the same message twice. */
export type PushChannel = 'onesignal' | 'webpush' | 'fcm';
export interface ChannelResult {
  channel: PushChannel;
  sent: number;
  failed: number;
  /** The company's own number of the message, to look it up in its dashboard. */
  message_id?: string;
}

type PushEnv = Pick<AppEnv, 'ONESIGNAL_APP_ID' | 'ONESIGNAL_REST_API_KEY' | 'VAPID_PUBLIC_KEY' | 'VAPID_PRIVATE_KEY' | 'PORTAL_URL'>;
const ONESIGNAL = 'onesignal:';
const ONESIGNAL_API = 'https://api.onesignal.com/notifications';
const WAIT_MS = 10_000;
/** The push services of Chrome and Edge, Firefox, Safari and Windows. Our server never posts to any other address. */
const PUSH_SERVICES = [/^fcm\.googleapis\.com$/, /^([a-z0-9-]+\.)*push\.services\.mozilla\.com$/, /^([a-z0-9-]+\.)*push\.apple\.com$/, /^([a-z0-9-]+\.)*notify\.windows\.com$/];

export const oneSignalReady = (env: PushEnv): boolean => Boolean(env.ONESIGNAL_APP_ID && env.ONESIGNAL_REST_API_KEY);
export const webPushReady = (env: PushEnv): boolean => Boolean(env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY);

/** A browser subscription as the browser itself writes it, or null if it is not one or points somewhere else. */
export function readSubscription(token: string): webpush.PushSubscription | null {
  if (!token.startsWith('{')) return null;
  try {
    const s = JSON.parse(token) as Partial<webpush.PushSubscription>;
    const url = new URL(String(s.endpoint));
    if (url.protocol !== 'https:' || url.port !== '' || !PUSH_SERVICES.some((h) => h.test(url.hostname))) return null;
    if (typeof s.keys?.p256dh !== 'string' || typeof s.keys.auth !== 'string') return null;
    return { endpoint: url.href, keys: { p256dh: s.keys.p256dh, auth: s.keys.auth } };
  } catch {
    return null;
  }
}

export const channelOf = (token: string): PushChannel => (token.startsWith(ONESIGNAL) ? 'onesignal' : token.startsWith('{') ? 'webpush' : 'fcm');

/** Refused when a device is linked: a made-up address, or a channel this server has no keys for. */
export function acceptsToken(env: PushEnv, token: string): boolean {
  const channel = channelOf(token);
  if (channel === 'onesignal') return oneSignalReady(env) && /^onesignal:[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(token);
  return channel === 'fcm' || (webPushReady(env) && readSubscription(token) !== null);
}

interface Outcome extends ChannelResult {
  invalid: string[];
}

async function viaOneSignal(env: PushEnv, tokens: string[], m: PushMessage, fetchImpl: typeof fetch): Promise<Outcome> {
  const res = await fetchImpl(ONESIGNAL_API, {
    method: 'POST',
    headers: { Authorization: `Key ${env.ONESIGNAL_REST_API_KEY}`, 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(WAIT_MS),
    body: JSON.stringify({
      app_id: env.ONESIGNAL_APP_ID,
      target_channel: 'push',
      include_subscription_ids: tokens.map((t) => t.slice(ONESIGNAL.length)),
      // English is required by OneSignal; the text is already in the person's own language.
      headings: { en: m.title },
      contents: { en: m.body },
      data: m.data,
      web_url: new URL(m.data.route_web ?? '/', env.PORTAL_URL).href,
      ...(m.data.icon ? { chrome_web_icon: m.data.icon, large_icon: m.data.icon } : {}),
      priority: 10,
      ttl: 86_400,
      // A second attempt after a lost answer does not ring twice.
      ...(m.data.notification_id ? { idempotency_key: m.data.notification_id } : {}),
    }),
  });
  if (!res.ok) throw new Error(`onesignal_http_${res.status}`);
  const answer = (await res.json()) as { id?: string; errors?: { invalid_player_ids?: string[] } | string[] };
  const gone = new Set(Array.isArray(answer.errors) ? [] : (answer.errors?.invalid_player_ids ?? []));
  // Without a number of the message, none of these devices is subscribed any more.
  const invalid = answer.id ? tokens.filter((t) => gone.has(t.slice(ONESIGNAL.length))) : tokens;
  return { channel: 'onesignal', sent: tokens.length - invalid.length, failed: invalid.length, invalid, ...(answer.id ? { message_id: answer.id } : {}) };
}

async function viaWebPush(env: PushEnv, tokens: string[], m: PushMessage, logger: Logger, send: typeof webpush.sendNotification): Promise<Outcome> {
  const payload = JSON.stringify({ notification: { title: m.title, body: m.body }, data: m.data });
  const invalid: string[] = [];
  let sent = 0;
  await Promise.all(
    tokens.map(async (token) => {
      const to = readSubscription(token);
      if (!to) return invalid.push(token);
      try {
        await send(to, payload, {
          vapidDetails: { subject: env.PORTAL_URL, publicKey: env.VAPID_PUBLIC_KEY!, privateKey: env.VAPID_PRIVATE_KEY! },
          TTL: 86_400, urgency: 'high', timeout: WAIT_MS,
        });
        sent += 1;
      } catch (err) {
        const status = (err as { statusCode?: number }).statusCode;
        if (status === 404 || status === 410) invalid.push(token);
        else logger.warn({ status: status ?? 'no_answer' }, 'Web push failed for one browser');
      }
      return undefined;
    }),
  );
  return { channel: 'webpush', sent, failed: tokens.length - sent, invalid };
}

/**
 * Sends one message to devices of every kind. `fallbacks` are Firebase addresses of phones linked through OneSignal: when
 * OneSignal itself does not answer, the phone is reached without it.
 */
export function createPushSender(
  env: PushEnv,
  logger: Logger,
  test: { fetchImpl?: typeof fetch; sendWeb?: typeof webpush.sendNotification; fcm?: PushSender } = {},
): PushSender {
  const fcm = test.fcm ?? createFcmPushSender(logger);
  return {
    async sendToTokens(tokens, message, fallbacks = new Map()) {
      const of = (c: PushChannel) => tokens.filter((t) => channelOf(t) === c);
      const results: ChannelResult[] = [];
      const invalidTokens: string[] = [];
      let broken: unknown = null;
      const run = async (job: () => Promise<Outcome>, channel: PushChannel, count: number) => {
        try {
          const { invalid, ...r } = await job();
          results.push(r);
          invalidTokens.push(...invalid);
        } catch (err) {
          broken = err;
          results.push({ channel, sent: 0, failed: count });
          logger.warn({ channel, err: err instanceof Error ? err.message : 'failed' }, 'A push channel did not accept the message');
          return false;
        }
        return true;
      };
      const viaFcm = (list: string[]) => async (): Promise<Outcome> => {
        const r = await fcm.sendToTokens(list, message);
        const sent = r.results?.[0]?.sent ?? list.length - r.invalidTokens.length;
        return { channel: 'fcm', sent, failed: list.length - sent, invalid: r.invalidTokens };
      };
      const direct = of('fcm');
      const phones = of('onesignal');
      if (phones.length > 0) {
        const ok = oneSignalReady(env) && (await run(() => viaOneSignal(env, phones, message, test.fetchImpl ?? fetch), 'onesignal', phones.length));
        if (!ok) direct.push(...phones.map((t) => fallbacks.get(t)).filter((t): t is string => t !== undefined));
      }
      const browsers = of('webpush');
      if (browsers.length > 0 && webPushReady(env)) await run(() => viaWebPush(env, browsers, message, logger, test.sendWeb ?? webpush.sendNotification), 'webpush', browsers.length);
      if (direct.length > 0) await run(viaFcm(direct), 'fcm', direct.length);
      // Tried again later only when nobody was reached, so that no device rings twice.
      if (broken && results.every((r) => r.sent === 0)) throw broken;
      return { invalidTokens, results };
    },
  };
}
