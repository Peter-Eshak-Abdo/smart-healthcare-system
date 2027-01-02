import { governorateByName, governorateOf, type DeliveryArea, type PharmacySettings } from '@smarthealth/contracts';
import type { Firestore } from 'firebase-admin/firestore';
import { COLLECTIONS, type FacilityDoc, type PharmacySettingsDoc } from '../../firebase/firestore-types.js';
import type { AuthLocals } from '../../security/auth-context.js';
import { AppError } from '../../shared/errors.js';

/** The pharmacy this person works in. */
export function pharmacyOf(auth: AuthLocals): string {
  const id = auth.employerId ?? auth.facilityIds[0];
  if (!id || !['pharmacist', 'pharmacy_manager', 'pharmacy_staff'].includes(auth.role)) throw new AppError('RBAC_FORBIDDEN', { detail: 'no_pharmacy' });
  return id;
}
export const managerOf = pharmacyOf;

/** What a pharmacy has before its manager opens the settings page for the first time: everything from its licence, and no orders. */
export async function pharmacySettings(db: Firestore, id: string): Promise<PharmacySettingsDoc> {
  const [saved, facility] = await Promise.all([db.collection(COLLECTIONS.pharmacySettings).doc(id).get(), db.collection(COLLECTIONS.facilities).doc(id).get()]);
  const doc = saved.data() as PharmacySettingsDoc | undefined;
  if (doc) return doc;
  const f = facility.data() as FacilityDoc | undefined;
  if (!f || f.type !== 'pharmacy') throw new AppError('RESOURCE_NOT_FOUND', { detail: 'pharmacy_not_found' });
  return {
    id, name: f.name, address: f.address ?? null, phone: f.phone ?? null, license_number: f.license_number ?? null, accepting_orders: false, delivery: false, pickup: true, instapay_ipa: null, instapay_phone: null, instapay_link: null, always_open: false,
    hours: [], governorate: (f.governorate ? governorateByName(f.governorate)?.code : undefined) ?? '01', district: null, geo: f.geo ?? null, areas: [], updated_at: '',
  };
}

export function toSettings(s: PharmacySettingsDoc, canEdit: boolean): PharmacySettings {
  return {
    pharmacy: { id: s.id, name: s.name, address: s.address, phone: s.phone, license_number: s.license_number }, accepting_orders: s.accepting_orders, delivery: s.delivery, pickup: s.pickup, instapay_ipa: s.instapay_ipa,
    instapay_phone: s.instapay_phone, instapay_link: s.instapay_link ?? null, always_open: s.always_open, hours: s.hours, governorate: s.governorate, district: s.district, geo: s.geo, areas: s.areas, can_edit: canEdit,
  };
}

/** Where the pharmacy stands on the map: its pin, or the middle of its governorate. */
export const placeOf = (s: PharmacySettingsDoc): { lat: number; lng: number } | null => {
  if (s.geo) return s.geo;
  const g = governorateOf(s.governorate);
  return g ? { lat: g.lat, lng: g.lng } : null;
};
export const areaOf = (s: PharmacySettingsDoc, district: string | undefined): DeliveryArea | undefined => (district && s.delivery ? s.areas.find((a) => a.district === district) : undefined);
