import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const backendRoot = path.resolve(__dirname, '../..');

function hydrateEnvFiles(target: NodeJS.ProcessEnv): void {
  if (target.VITEST || target.NODE_ENV === 'test') return;
  for (const filename of ['.env', '.env.local']) {
    const filePath = path.join(backendRoot, filename);
    if (!fs.existsSync(filePath)) continue;
    const raw = fs.readFileSync(filePath, 'utf8');
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eq = trimmed.indexOf('=');
      if (eq <= 0) continue;
      const key = trimmed.slice(0, eq).trim();
      if (!key || target[key] !== undefined) continue;
      let val = trimmed.slice(eq + 1).trim();
      if (
        (val.startsWith('"') && val.endsWith('"')) ||
        (val.startsWith("'") && val.endsWith("'"))
      ) {
        val = val.slice(1, -1);
      }
      // An empty line in the file means "not set", so that the default counts.
      if (val) target[key] = val;
    }
  }
}

const base64Key32 = z
  .string()
  .refine((val) => Buffer.from(val, 'base64').length === 32, 'Expected 32-byte base64 key');

const pemEd25519 = z.string().includes('PRIVATE KEY');

export const EnvSchema = z
  .object({
    APP_ENV: z.enum(['local', 'test', 'staging', 'production']).default('local'),
    PORT: z.coerce.number().int().min(1).max(65535).default(4000),
    APP_VERSION: z.string().default('1.0.0'),
    GIT_COMMIT: z.string().default('dev'),
    /** Comma-separated CORS allowlist, e.g. `http://localhost:3000,https://app.example.com`. */
    WEB_ORIGIN: z
      .string()
      .optional()
      .refine(
        (v) => !v || v.split(',').every((o) => /^https?:\/\/[^\s,]+$/.test(o.trim())),
        'WEB_ORIGIN must be a comma-separated list of http(s) origins',
      ),
    /** Local/test only: auto-verify clinician licences at self-registration (ignored in staging/production). */
    DEV_AUTO_VERIFY_STAFF: z.enum(['true', 'false']).optional(),
    FIREBASE_PROJECT_ID: z.string().min(2).optional(),
    FIREBASE_CLIENT_EMAIL: z.string().email().optional(),
    FIREBASE_PRIVATE_KEY: z.string().min(20).optional(),
    FIREBASE_SERVICE_ACCOUNT_JSON: z.string().min(10).optional(),
    FIREBASE_STORAGE_BUCKET: z.string().min(3).optional(),
    REDIS_URL: z.string().optional(),
    UPSTASH_REDIS_REST_URL: z.string().url().optional(),
    UPSTASH_REDIS_REST_TOKEN: z.string().min(10).optional(),
    KEK_CURRENT_ID: z.string().regex(/^k\d+$/).default('k1'),
    KEK_K1: base64Key32.optional(),
    KEK_K2: base64Key32.optional(),
    BLIND_INDEX_KEY: base64Key32.optional(),
    RX_SIGNING_KEY_ID: z.string().default('rx-2026-11'),
    RX_SIGNING_PRIVATE_KEY: pemEd25519.optional(),
    RX_SIGNING_PREVIOUS_PUBLIC_KEYS: z.string().optional(),
    EMERGENCY_CARD_SIGNING_KEY_ID: z.string().default('ec-2026-11'),
    EMERGENCY_CARD_SIGNING_PRIVATE_KEY: pemEd25519.optional(),
    EMERGENCY_CARD_SIGNING_PREVIOUS_PUBLIC_KEYS: z.string().optional(),
    GEMINI_API_KEY: z.string().min(10).optional(),
    GEMINI_API_KEYS: z.string().optional(),
    GEMINI_MODEL: z.string().default('gemini-3.6-flash'),
    GEMINI_TIER1_MODEL: z.string().default('gemini-3.5-flash-lite'),
    GEMINI_TIER2_MODEL: z.string().default('gemini-3.6-flash'),
    GEMINI_EMBEDDING_MODEL: z.string().default('gemini-embedding-001'),
    GROQ_API_KEY: z.string().min(10).optional(),
    GROQ_MODEL: z.string().default('openai/gpt-oss-120b'),
    GROQ_TIER1_MODEL: z.string().default('openai/gpt-oss-20b'),
    GROQ_TIER2_MODEL: z.string().default('openai/gpt-oss-120b'),
    AI_DAILY_LIMIT_PATIENT_CHAT: z.coerce.number().int().positive().default(25),
    AI_DAILY_LIMIT_PATIENT_VISION: z.coerce.number().int().positive().default(8),
    AI_DAILY_LIMIT_DOCTOR: z.coerce.number().int().positive().default(60),
    AI_DAILY_LIMIT_PHARMACIST: z.coerce.number().int().positive().default(40),
    BIOMETRIC_TRANSFORM_SECRET: z.string().min(16).optional(),
    BIOMETRIC_TRANSFORM_KEY_VERSION: z.coerce.number().int().positive().default(1),
    FACE_MATCH_ACCEPT: z.coerce.number().default(0.5),
    FACE_MATCH_POSSIBLE: z.coerce.number().default(0.4),
    FACE_MATCH_MARGIN: z.coerce.number().default(0.08),
    // Requires a second factor (aal2) for every staff API call. Off by default because the demo
    // accounts have no TOTP enrolled; turn it on wherever real patient data is used.
    STAFF_MFA_REQUIRED: z
      .string()
      .optional()
      .transform((v) => v === 'true'),
    // Notification delivery (issue #22). Push uses the Firebase Admin credentials above (FCM).
    FCM_ENABLED: z
      .string()
      .optional()
      .transform((v) => v !== 'false'),
    /** OneSignal sends the push messages when both are set. Without them, or when it does not answer, ours are used. */
    ONESIGNAL_APP_ID: z.string().uuid().optional(),
    ONESIGNAL_REST_API_KEY: z.string().min(20).optional(),
    /** Our own web push without any company: `npx web-push generate-vapid-keys`. */
    VAPID_PUBLIC_KEY: z.string().regex(/^[A-Za-z0-9_-]{87}$/).optional(),
    VAPID_PRIVATE_KEY: z.string().regex(/^[A-Za-z0-9_-]{43}$/).optional(),
    /** The API makes a backup every day by itself. `false` switches that off. */
    BACKUP_DAILY: z
      .string()
      .optional()
      .transform((v) => v !== 'false'),
    /** `false` reads the database every time, to compare or to look for a fault. */
    FIRESTORE_CACHE: z
      .string()
      .optional()
      .transform((v) => v !== 'false'),
    /** `sandbox` is a test company without money. `paymob` needs the keys below and is off until they are complete. */
    PAYMENT_GATEWAY: z.enum(['sandbox', 'paymob', 'off']).default('sandbox'),
    PAYMOB_SECRET_KEY: z.string().min(10).optional(),
    PAYMOB_PUBLIC_KEY: z.string().min(10).optional(),
    PAYMOB_HMAC_SECRET: z.string().min(10).optional(),
    /** Only for asking Paymob about a payment whose message never came. */
    PAYMOB_API_KEY: z.string().min(10).optional(),
    PAYMOB_CARD_INTEGRATION_ID: z.coerce.number().int().positive().optional(),
    PAYMOB_WALLET_INTEGRATION_ID: z.coerce.number().int().positive().optional(),
    /** Public address of this API, for the messages of the payment company. Render gives its own by itself. */
    API_PUBLIC_URL: z.string().url().optional(),
    RENDER_EXTERNAL_URL: z.string().url().optional(),
    /** Address of the web portal, for the links on receipts and the page after a payment. */
    PORTAL_URL: z.string().url().default('https://smart-healthcare-system-web-admin.vercel.app'),
    SMS_PROVIDER: z.enum(['none', 'twilio', 'webhook']).default('none'),
    TWILIO_ACCOUNT_SID: z.string().min(10).optional(),
    TWILIO_AUTH_TOKEN: z.string().min(10).optional(),
    TWILIO_FROM: z.string().min(3).optional(),
    SMS_WEBHOOK_URL: z.string().url().optional(),
    SMS_WEBHOOK_TOKEN: z.string().min(8).optional(),
    MIN_CLIENT_VERSION_ANDROID: z.string().default('1.0.0'),
    MIN_CLIENT_VERSION_IOS: z.string().default('1.0.0'),
    MIN_CLIENT_VERSION_WEB: z.string().default('1.0.0'),
    EMERGENCY_PHONE: z.string().default('123'),
    FEATURE_ER_INTAKE: z
      .string()
      .optional()
      .transform((v) => v === 'true'),
    FEATURE_PASSKEY: z
      .string()
      .optional()
      .transform((v) => v === 'true'),
  })
  .passthrough();

export type AppEnv = z.infer<typeof EnvSchema>;

/** Settings of outside services. The system works without each of them, so a mistyped one must not stop it. */
const OUTSIDE = /^(ONESIGNAL|VAPID|PAYMOB|GEMINI_API|GROQ_API|TWILIO|SMS_WEBHOOK)_|^(GROQ_API_KEY|GEMINI_API_KEYS?|API_PUBLIC_URL|PAYMENT_GATEWAY)$/;

/**
 * Removes spaces around pasted values. An empty outside setting counts as not set, and so does one with a wrong form:
 * its name, never its value, goes to `unreadable`. A wrong payment company switches online payment off.
 */
export function cleanSettings(source: NodeJS.ProcessEnv): { values: Record<string, string | undefined>; unreadable: string[] } {
  const values: Record<string, string | undefined> = { ...source };
  const unreadable: string[] = [];
  for (const [name, rule] of Object.entries(EnvSchema.shape)) {
    const given = source[name];
    if (given === undefined) continue;
    if (!OUTSIDE.test(name)) continue;
    const value = name === 'PAYMENT_GATEWAY' ? given.trim().toLowerCase() : given.trim();
    values[name] = value || undefined;
    if (value && !rule.safeParse(value).success) {
      values[name] = name === 'PAYMENT_GATEWAY' ? 'off' : undefined;
      unreadable.push(name);
    }
  }
  values.GIT_COMMIT = source.GIT_COMMIT ?? source.RENDER_GIT_COMMIT?.slice(0, 7);
  return { values, unreadable };
}

export function loadEnv(source?: NodeJS.ProcessEnv): AppEnv {
  if (!source) {
    hydrateEnvFiles(process.env);
    return EnvSchema.parse(cleanSettings(process.env).values);
  }
  return EnvSchema.parse(cleanSettings(source).values);
}
