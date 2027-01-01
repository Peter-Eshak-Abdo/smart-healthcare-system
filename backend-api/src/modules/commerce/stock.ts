import type { CatalogItem, StockItem } from '@smarthealth/contracts';
import { getEgyptDrugCatalog, type EgyptDrugCatalogItem } from '../../ai/rag/retriever.js';
import type { StockDoc } from '../../firebase/firestore-types.js';
import { addDays, cairoDate } from '../../shared/cairo-time.js';
import { AppError } from '../../shared/errors.js';
import { toEgp, toPt } from '../payments/engine.js';
import { displayName, isOnMarket, priceOf } from '../ref/medicines.js';

/** The shelf of a pharmacy, in whole packs. */

export const stockId = (pharmacyId: string, drugId: string): string => `${pharmacyId}_${drugId}`;
export const drugOf = (id: string): EgyptDrugCatalogItem | undefined => getEgyptDrugCatalog().get(id);

export const onHand = (s: StockDoc): number => s.batches.reduce((n, b) => n + b.quantity, 0);
const usable = (s: StockDoc, today: string) => s.batches.filter((b) => b.expires > today && b.quantity > 0);
/** Expired packs are on the shelf but can never be sold. */
export const availableOf = (s: StockDoc | undefined, today = cairoDate()): number =>
  s ? Math.max(0, usable(s, today).reduce((n, b) => n + b.quantity, 0) - s.reserved) : 0;

export function priceOfStock(s: StockDoc | undefined, d: EgyptDrugCatalogItem): number | null {
  if (s?.sell_price_pt) return s.sell_price_pt;
  const price = priceOf(d);
  return price === null || price <= 0 ? null : toPt(price);
}

/** Takes packs, the ones that expire first. */
export function take(s: StockDoc, quantity: number, today = cairoDate()): { stock: StockDoc; taken: StockDoc['batches'] } {
  const taken: StockDoc['batches'] = [];
  let left = quantity;
  const order = [...usable(s, today)].sort((a, b) => a.expires.localeCompare(b.expires));
  for (const b of order) {
    if (left <= 0) break;
    const n = Math.min(b.quantity, left);
    taken.push({ ...b, quantity: n });
    left -= n;
  }
  if (left > 0) throw new AppError('ORDER_OUT_OF_STOCK', { detail: s.drug_id });
  const batches = s.batches
    .map((b) => ({ ...b, quantity: b.quantity - (taken.find((t) => t.batch === b.batch && t.expires === b.expires)?.quantity ?? 0) }))
    .filter((b) => b.quantity > 0);
  return { stock: { ...s, batches }, taken };
}

export function putBack(s: StockDoc, taken: StockDoc['batches']): StockDoc {
  const batches = s.batches.map((b) => ({ ...b }));
  for (const t of taken) {
    const same = batches.find((b) => b.batch === t.batch && b.expires === t.expires);
    if (same) same.quantity += t.quantity;
    else batches.push({ ...t });
  }
  return { ...s, batches };
}

/**
 * How many of the prescription's units are in one pack, or null when the catalogue does not say it. Doctors write
 * bottles and tubes as 1 or 2, and sometimes as a number of millilitres or doses.
 */
export function unitsPerPack(d: EgyptDrugCatalogItem, unit: string, prescribed: number): number | null {
  const [, n = '', label = ''] = /^(\d+(?:\.\d+)?)\s*(.*)$/.exec(d.packSize ?? '') ?? [];
  const count = Number(n);
  if (!count) return null;
  const l = label.toLowerCase();
  const measure = l.startsWith('ml') ? 'ml' : l.startsWith('g ') ? 'g' : null;
  if (measure) return unit.toLowerCase() === measure ? count : prescribed <= 5 ? 1 : null;
  if (l.startsWith('pack')) return count > 1 ? count : prescribed <= 5 ? 1 : null;
  return count;
}

/** Packs that cover `units`; a medicine is never cut, so the last pack can hold a little more. */
export function packsFor(d: EgyptDrugCatalogItem, units: number, unit: string, prescribed = units): number {
  const per = unitsPerPack(d, unit, prescribed);
  return per === null ? 1 : Math.max(1, Math.ceil(units / per));
}

export function alertsOf(s: StockDoc, today = cairoDate()): StockItem['alerts'] {
  const out: StockItem['alerts'] = [];
  const left = availableOf(s, today);
  if (left === 0) out.push('out');
  else if (left <= s.low_at) out.push('low');
  const filled = s.batches.filter((b) => b.quantity > 0);
  if (filled.some((b) => b.expires <= today)) out.push('expired');
  const next = filled.map((b) => b.expires).filter((e) => e > today).sort()[0];
  if (next && next <= addDays(today, 30)) out.push('expires_30');
  else if (next && next <= addDays(today, 60)) out.push('expires_60');
  else if (next && next <= addDays(today, 90)) out.push('expires_90');
  return out;
}

export function toStockItem(s: StockDoc, showCost: boolean): StockItem | null {
  const d = drugOf(s.drug_id);
  if (!d) return null;
  return {
    drug_id: s.drug_id, name: displayName(d.brandNameEn), name_ar: displayName(d.brandNameAr), strength: d.strength, active_ingredient: d.genericNameEn, requires_prescription: d.requiresPrescription,
    is_controlled: d.isControlled, batches: [...s.batches].sort((a, b) => a.expires.localeCompare(b.expires)), on_hand: onHand(s), reserved: s.reserved, available: availableOf(s), low_at: s.low_at,
    sell_price_egp: toEgp(priceOfStock(s, d) ?? 0), cost_price_egp: showCost && s.cost_price_pt !== null ? toEgp(s.cost_price_pt) : null, alerts: alertsOf(s), updated_at: s.updated_at,
  };
}

export function toCatalogItem(s: StockDoc): CatalogItem | null {
  const d = drugOf(s.drug_id);
  const price = d ? priceOfStock(s, d) : null;
  if (!d || price === null || !isOnMarket(d)) return null;
  return {
    drug_id: d.id, name: displayName(d.brandNameEn), name_ar: displayName(d.brandNameAr), strength: d.strength, pack_size: d.packSize || null, price_egp: toEgp(price), available: availableOf(s),
    requires_prescription: d.requiresPrescription, is_controlled: d.isControlled,
  };
}
