import { ApiRequestError } from '@/lib/api/errors';

/**
 * National mental-health helpline (Egypt, General Secretariat of Mental Health). Single source of
 * truth for the web app; product/clinical owners must confirm it before each release.
 */
export const MENTAL_HEALTH_HOTLINE = '08008880700';
export const AMBULANCE_NUMBER = '123';

/** Specialties offered when AI triage is unavailable. `code` matches the backend specialty codes. */
export const MANUAL_SPECIALTIES = [
  { code: 'internal_medicine', ar: 'باطنة عامة', en: 'General internal medicine' },
  { code: 'neurology', ar: 'مخ وأعصاب', en: 'Neurology' },
  { code: 'cardiology', ar: 'قلب وأوعية دموية', en: 'Cardiology' },
  { code: 'dermatology', ar: 'جلدية', en: 'Dermatology' },
  { code: 'pediatrics', ar: 'أطفال', en: 'Pediatrics' },
  { code: 'orthopedics', ar: 'عظام', en: 'Orthopedics' },
  { code: 'obgyn', ar: 'نسا وتوليد', en: 'Obstetrics & gynecology' },
] as const;
export type ManualSpecialty = (typeof MANUAL_SPECIALTIES)[number];

function normalize(input: string): string {
  return input
    .toLowerCase()
    .replace(/[ً-ٰٟـ]/g, '') // diacritics + tatweel
    .replace(/[أإآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/['’‘`]/g, '') // don't -> dont
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const PHRASES = [
  'هنتحر', 'هانتحر', 'انتحر', 'الانتحار', 'افكر في الانتحار',
  'اقتل نفسي', 'اموت نفسي', 'ازاي اموت', 'اخلص من حياتي', 'انهي حياتي', 'انهى حياتي',
  'مش عايز اعيش', 'مش عايزه اعيش', 'مش عاوز اعيش', 'مش عاوزه اعيش', 'تعبت من الحياه', 'مبقاش عندي سبب اعيش',
  'اوذي نفسي', 'اؤذي نفسي', 'اجرح نفسي', 'ايذاء نفسي', 'اذي نفسي',
  'kill myself', 'suicide', 'suicidal', 'end my life', 'dont want to live', 'want to die',
  'hurt myself', 'self harm', 'selfharm', 'no reason to live',
].map(normalize);

// "I want to die" — separate so "مش عايز اموت" (I do NOT want to die) does not trigger it.
const WANT_TO_DIE = /(عايز|عايزه|عاوز|عاوزه|نفسي)\s+اموت/g;

/**
 * Local, offline self-harm check. Runs BEFORE any network call: 0 AI tokens, and the text is never
 * sent anywhere when it matches. Deliberately sensitive — a false alarm shows a kind screen, a miss
 * could cost a life.
 */
export function detectSelfHarm(text: string): boolean {
  const s = normalize(text);
  if (!s) return false;
  if (PHRASES.some((p) => s.includes(p))) return true;
  for (const m of s.matchAll(WANT_TO_DIE)) {
    const before = s.slice(0, m.index).trimEnd();
    const negated = before.endsWith('مش') || before.endsWith('ما') || before.endsWith('لا');
    if (!negated) return true;
  }
  return false;
}

/** True when the AI service itself is unavailable (server error / unreachable), not a user-fixable error. */
export function isAiUnavailable(err: unknown): boolean {
  if (err instanceof ApiRequestError) {
    return err.status >= 500 || err.code === 'AI_SERVICE_UNAVAILABLE' || err.code === 'AI_TIMEOUT';
  }
  // fetch() rejects with a TypeError when the network/server is unreachable.
  return err instanceof TypeError;
}
