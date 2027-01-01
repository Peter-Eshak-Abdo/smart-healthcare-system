import { randomUUID } from 'node:crypto';
import { expect } from 'vitest';
import { getEgyptDrugCatalog, type EgyptDrugCatalogItem } from '../../src/ai/rag/retriever.js';
import { COLLECTIONS, type AppointmentDoc, type StockDoc } from '../../src/firebase/firestore-types.js';
import { alternativesTo, isOnMarket, priceOf } from '../../src/modules/ref/medicines.js';
import { addDays, cairoDate, cairoToUtc } from '../../src/shared/cairo-time.js';
import { CLINIC, PHARMACY, World } from './world.js';

const all = [...getEgyptDrugCatalog().values()].filter((d) => isOnMarket(d) && (priceOf(d) ?? 0) > 0);
const tablets = all.filter((d) => /^\d+ Tab/i.test(d.packSize));
const pick = (test: (d: EgyptDrugCatalogItem) => boolean): EgyptDrugCatalogItem => {
  const d = tablets.find(test);
  if (!d) throw new Error('The catalogue has no such medicine');
  return d;
};
export const OTC = pick((d) => !d.requiresPrescription && !d.isControlled);
export const RX = pick((d) => d.requiresPrescription && !d.isControlled && alternativesTo(d, tablets).length > 0);
export const GENERIC = alternativesTo(RX, tablets)[0]!;
export const packOf = (d: EgyptDrugCatalogItem): number => parseInt(d.packSize, 10);

export const AREA = '01-01';
export const FAR_AREA = '01-02';
export const address = (district = AREA) => ({
  governorate: district.slice(0, 2), district, street: 'Test street', building: '5', floor: '', apartment: '2', landmark: '', geo: { lat: 30.05, lng: 31.24 },
});
export const key = () => ({ 'Idempotency-Key': randomUUID() });
export const egp = (pt: number) => pt / 100;
/** Far enough ahead that a cancellation is early at any hour of the day. */
export const inTwoDays = () => addDays(cairoDate(), 2);
export const at = (time: string, date = inTwoDays()) => cairoToUtc(date, time)!.toISOString();

/** A clinic that takes bookings and InstaPay, with a secretary. */
export async function openClinic(w: World, settings: object = {}) {
  const doctor = w.user('doctor', { specialtyCode: 'cardiology' });
  const secretary = w.employee('secretary', doctor);
  const weekly = Array.from({ length: 7 }, (_, weekday) => ({ weekday, start: '09:00', end: '21:00' }));
  const schedule = { facility_id: CLINIC, accepting_bookings: true, slot_minutes: 30, fee_egp: 400, weekly, closed_dates: [] };
  expect((await w.call('put', '/doctor/schedule', doctor, schedule)).status).toBe(200);
  const body = {
    queue_mode: 'fcfs', minutes: { new: 20, follow_up: 10, rep: 5 }, rep_every: 3, follow_up_fee_egp: 150, follow_up_days: 14, instapay_ipa: 'clinic@instapay', instapay_phone: '01012345678', prepay_required: false, clinic_name: null, clinic_address: null, ...settings,
  };
  expect((await w.call('put', '/clinic/settings', doctor, body)).status).toBe(200);
  return { doctor, secretary };
}
export async function book(w: World, patient: string, doctor: string, starts_at = at('10:00'), over: object = {}): Promise<string> {
  const res = await w.call('post', '/appointments', patient, { doctor_id: doctor, starts_at, ...over }, key());
  expect(res.status, JSON.stringify(res.body)).toBe(201);
  return res.body.id as string;
}
export const visit = (w: World, id: string) => w.db.row<AppointmentDoc>(COLLECTIONS.appointments, id)!;

/** An open pharmacy with a manager, an employee and a full shelf. */
export async function openPharmacy(w: World, over: object = {}) {
  const manager = w.user('pharmacy_manager');
  const staff = w.employee('pharmacy_staff', PHARMACY);
  const body = {
    accepting_orders: true, delivery: true, pickup: true, instapay_ipa: 'pharmacy@instapay', instapay_phone: '01112345678', always_open: true, hours: [], governorate: '01', district: AREA, geo: { lat: 30.06, lng: 31.25 },
    areas: [{ district: AREA, fee_egp: 20, eta_minutes: 45 }, { district: FAR_AREA, fee_egp: 35, eta_minutes: 90 }], ...over,
  };
  const res = await w.call('put', '/pharmacy/settings', manager, body);
  expect(res.status, JSON.stringify(res.body)).toBe(200);
  for (const d of [OTC, RX, GENERIC]) await shelve(w, manager, d.id, 10);
  return { manager, staff };
}
export async function shelve(w: World, manager: string, drug_id: string, quantity: number, over: object = {}) {
  const res = await w.call('put', `/pharmacy/stock/${drug_id}`, manager, { drug_id, batches: [{ batch: 'B1', expires: addDays(cairoDate(), 400), quantity }], low_at: 3, sell_price_egp: 50, cost_price_egp: 30, ...over });
  expect(res.status, JSON.stringify(res.body)).toBe(200);
}
export const shelf = (w: World, drugId: string) => w.db.row<StockDoc>(COLLECTIONS.pharmacyStock, `${PHARMACY}_${drugId}`)!;

/** A prescription that the doctor signed through the real route, so its seal is real too. */
export async function prescribe(w: World, doctor: string, patient: string, d = RX, quantity = packOf(d), over: object = {}) {
  w.db.seed(COLLECTIONS.drugReference, d.id, {
    brand_name: d.brandNameEn, generic_name: d.genericNameEn, active_ingredient: d.activeIngredients[0], strength: d.strength, dosage_form: d.dosageForm, base_unit: 'tablet', atc_code: d.atcCode, is_controlled: d.isControlled, is_active: true,
  });
  w.grant(patient, doctor);
  const encounter_id = randomUUID();
  w.db.seed(COLLECTIONS.encounters, encounter_id, {
    patient_id: patient, doctor_id: doctor, doctor_name: 'Dr', doctor_specialty_code: null, facility_id: CLINIC, facility_name: 'Clinic', encounter_type: 'outpatient', status: 'open', visibility: 'normal', diagnoses: [], addenda: [], prescription_ids: [],
    started_at: new Date().toISOString(), ended_at: null, version: 1,
  });
  const item = { client_key: 'a', drug_id: d.id, dose: '1 tablet', route: 'oral', frequency: 'once_daily', duration_days: 30, quantity, quantity_unit: 'tablet', substitution_allowed: true, ...over };
  const res = await w.call('post', '/prescriptions', doctor, { patient_id: patient, encounter_id, items: [item] }, key());
  expect(res.status, JSON.stringify(res.body)).toBe(201);
  const line = w.db.rows<{ id: string; prescription_id: string; patient_id: string }>(COLLECTIONS.prescriptionItems).filter((i) => i.patient_id === patient).at(-1)!;
  return { id: line.prescription_id, item: line.id };
}

export const cart = (items: Array<{ drug_id: string; quantity: number; prescription_item_id?: string }>, over: object = {}) => ({
  pharmacy_id: PHARMACY, fulfilment: 'delivery', district: AREA, items, delivery: { address: address(), phone: '01012345678', backup_phone: '01212345678', note: '' }, method: 'CASH', ...over,
});
export async function order(w: World, patient: string, body: object, headers = key()) {
  const res = await w.call('post', '/orders', patient, body, headers);
  expect(res.status, JSON.stringify(res.body)).toBe(201);
  return res.body as { order: { id: string; version: number; items: Array<{ key: string }>; [k: string]: unknown }; payment: { id: string; [k: string]: unknown } };
}
