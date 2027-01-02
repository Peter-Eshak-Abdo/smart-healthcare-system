'use client';

import { useLocale } from 'next-intl';

/** Response shapes of the patient endpoints (as returned by backend-api). */
export interface LocalizedName {
  en: string;
  ar: string;
}
export interface Allergy {
  id: string;
  allergen_type: string;
  allergen: { code: string; name: LocalizedName } | null;
  free_text: string | null;
  severity: 'mild' | 'moderate' | 'severe' | 'anaphylaxis';
  reaction: string | null;
}
export interface CriticalInfo {
  blood_type: { value: string; source: string };
  allergies: Allergy[];
  chronic_conditions: Array<{ id: string; icd10_code: string | null; name: LocalizedName }>;
  current_medications: Array<{ drug: { id: string; display: string }; dose_text: string; since: string | null; until: string | null }>;
}
export interface RxSummary {
  id: string;
  rx_number: string;
  status: 'pending' | 'partially_dispensed' | 'dispensed' | 'cancelled' | 'expired';
  issued_at: string;
  expires_at: string;
  doctor: { name: string };
  item_count: number;
  remaining_item_count: number;
}
export interface RxItem {
  id: string;
  drug: { id: string; brand_name: string; generic_name: string; strength: string };
  dose: string;
  frequency: string;
  duration_days: number;
  quantity_prescribed: number;
  quantity_dispensed: number;
  quantity_remaining: number;
  quantity_unit: string;
  instructions: string | null;
  status: string;
}
export interface RxDetail extends Omit<RxSummary, 'doctor' | 'item_count' | 'remaining_item_count'> {
  prescriber: { name: string; specialty: string | null; facility: string | null };
  items: RxItem[];
  dispensations: Array<{ id: string; dispensed_at: string; pharmacy: { name: string } }>;
}
export interface Grant {
  id: string;
  practitioner: { name: string; type: string; facility: string | null };
  scope: 'read_only' | 'read_write';
  status: string;
  granted_at: string;
  expires_at: string;
}
export interface AccessLogEntry {
  id: string;
  occurred_at: string;
  actor_name: string;
  actor_role: string;
  /** Where this person works, and why an emergency crew opened the file. */
  facility?: string | null;
  reason?: string | null;
  action: string;
  resource_type: string;
}
export interface Encounter {
  id: string;
  started_at: string;
  encounter_type: string;
  facility: { name: string } | null;
  doctor: { name: string } | null;
  diagnoses: Array<{ icd10_code: string; name: LocalizedName; is_primary: boolean }>;
  prescription_ids: string[];
  visibility: 'normal' | 'restricted';
}
export interface Contact {
  id: string;
  full_name: string;
  relationship: string;
  phone: string;
  priority: number;
  share_with_emergency: boolean;
}

/** Locale-aware date / time / name helpers. */
export function useFormat() {
  const locale = useLocale();
  const ar = locale !== 'en';
  const tag = ar ? 'ar-EG' : 'en-GB';
  return {
    ar,
    date: (iso: string | null | undefined) =>
      iso ? new Date(iso).toLocaleDateString(tag, { day: 'numeric', month: 'long', year: 'numeric' }) : '',
    dateTime: (iso: string | null | undefined) =>
      iso
        ? new Date(iso).toLocaleString(tag, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
        : '',
    name: (n: LocalizedName | null | undefined) => (n ? (ar ? n.ar : n.en) : ''),
  };
}

/** Egyptian mobile -> E.164 (`01001234567` -> `+201001234567`), null if not plausible. */
export function normalizePhoneE164(raw: string): string | null {
  const d = raw.replace(/[^\d+]/g, '');
  if (/^01[0125]\d{8}$/.test(d)) return `+2${d}`;
  if (/^0020\d{10}$/.test(d)) return `+${d.slice(2)}`;
  if (/^\+[1-9]\d{6,14}$/.test(d)) return d;
  return null;
}
