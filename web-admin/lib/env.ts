/**
 * Single place that reads public env vars. Values are sanitised because a very common copy/paste
 * mistake is pasting from the Firebase console's JS snippet, e.g. `NEXT_PUBLIC_FIREBASE_API_KEY=AIza…,`
 * or `"AIza…"`. A trailing comma makes Firebase reject the key ("API key not valid") and blocks login.
 *
 * NOTE: Next.js only inlines `process.env.NEXT_PUBLIC_*` when written literally, so every variable
 * is referenced by its full name below.
 */
export function cleanEnv(raw: string | undefined): string {
  if (!raw) return '';
  let v = raw.trim();
  // strip a trailing `,` or `;` left over from a JS object literal
  v = v.replace(/[,;]+$/, '').trim();
  if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
    v = v.slice(1, -1).trim();
  }
  return v;
}

function cleanUrl(raw: string | undefined, fallback: string): string {
  const v = cleanEnv(raw);
  return (v || fallback).replace(/\/+$/, '');
}

export const API_BASE_URL = cleanUrl(process.env.NEXT_PUBLIC_API_BASE_URL, 'http://localhost:4000');
/**
 * Where the browser sends API calls: this site's own address, which `next.config.ts` forwards to
 * API_BASE_URL. Some networks (seen in Egypt) drop every connection to *.onrender.com, which made
 * sign-in fail for everyone on them; the site itself is always reachable. It also needs no CORS.
 */
export const BROWSER_API_BASE = '';
export const APP_VERSION = cleanEnv(process.env.NEXT_PUBLIC_APP_VERSION) || '1.0.0';
export const AUTH_EMULATOR_HOST = cleanEnv(process.env.NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_HOST);

export const FIREBASE_WEB_CONFIG = {
  apiKey: cleanEnv(process.env.NEXT_PUBLIC_FIREBASE_API_KEY),
  authDomain: cleanEnv(process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN),
  projectId: cleanEnv(process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID),
  storageBucket: cleanEnv(process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET),
  messagingSenderId: cleanEnv(process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID),
  appId: cleanEnv(process.env.NEXT_PUBLIC_FIREBASE_APP_ID),
};
/** Optional. Without it, or when Google refuses it, maps are drawn from OpenStreetMap. */
export const GOOGLE_MAPS_KEY = cleanEnv(process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY);
