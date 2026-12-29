import type { EgyptDrugCatalogItem } from '../../ai/rag/retriever.js';

/**
 * Prices come from github.com/karem505/egyptian-drug-database (CC0), refreshed from the Drug Eye
 * registry in June 2026. Egypt sets medicine prices by decree, so clients always show this date and
 * say that the price printed on the pack is the one that counts.
 */
export const PRICES_AS_OF = '2026-06-20';

/** Curated entries whose price has no match in the source: better no price than a guessed one. */
const PRICE_NOT_IN_SOURCE: ReadonlySet<string> = new Set(['drug-amoxil-500']);

const OFF_MARKET = /\((?:n\/a(?: yet)?|cancelled|illegal import)\)/i;
const MARKET_NOTE = /\s*\((?:n\/a(?: yet)?|cancelled|illegal import|net price)\)/gi;

export const isOnMarket = (d: EgyptDrugCatalogItem): boolean => !OFF_MARKET.test(d.brandNameEn);
export const displayName = (name: string): string => name.replace(MARKET_NOTE, '').trim();
export const priceOf = (d: EgyptDrugCatalogItem): number | null =>
  PRICE_NOT_IN_SOURCE.has(d.id) ? null : d.priceEgp;

/** `500 mg`, `500MG` and `0.5 gm` are one strength; null when the pack does not state one. */
export function normalizeStrength(raw: string): string | null {
  const text = raw.toLowerCase().replace(/\s+/g, '').replace(/grams?|gms?(?![a-z])/g, 'g');
  if (!/\d(?:mg|mcg|µg|g|iu|i\.u|%|meq|units?)/.test(text)) return null;
  return text.replace(/(\d+(?:\.\d+)?)g(?![a-z])/g, (_, n: string) => `${Number(n) * 1000}mg`);
}

/** Same ingredients, same strength, same form: the only kind of swap a pharmacist may make. */
export function isInterchangeable(a: EgyptDrugCatalogItem, b: EgyptDrugCatalogItem): boolean {
  const key = (d: EgyptDrugCatalogItem) => [...d.activeIngredients].sort().join('|');
  const strength = normalizeStrength(a.strength);
  return (
    strength !== null &&
    strength === normalizeStrength(b.strength) &&
    a.dosageForm === b.dosageForm &&
    key(a) === key(b)
  );
}

export function alternativesTo(
  target: EgyptDrugCatalogItem,
  catalog: Iterable<EgyptDrugCatalogItem>,
): EgyptDrugCatalogItem[] {
  return [...catalog]
    .filter((d) => d.id !== target.id && isOnMarket(d) && isInterchangeable(target, d))
    .sort((a, b) => a.priceEgp - b.priceEgp);
}
