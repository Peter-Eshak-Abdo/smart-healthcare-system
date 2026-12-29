import { aad, type FieldAad, type FieldCipher } from './field-cipher.js';

const ENVELOPE = /^v1\.(k\d+)\.[\w-]+\.[\w-]+\.[\w-]+$/;

type Row = Record<string, unknown>;

/** Each value is bound to its record and column, so rewriting it needs the exact name it was written with. */
function contextOf(table: string, rowId: string, field: string, owner: Row | null): FieldAad {
  if (!owner) return aad(table, field, rowId);
  if (table === 'encounters' && field === 'text_enc') return aad(table, `addendum_${String(owner.id)}`, rowId);
  if (table === 'encounters' && field === 'clinical_notes_enc') return aad(table, `diag_${String(owner.id)}`, rowId);
  if (table === 'prescriptions' && field === 'justification_enc') {
    return aad(table, `alert_just_${String(owner.alert_key)}`, rowId);
  }
  if (table === 'assistant_sessions') return aad('assistant_messages', field, String(owner.id));
  return aad(table, field, rowId);
}

/**
 * Re-encrypts every value of one document that is not under the current key.
 * `failed` lists fields that could not be read: the old key must be kept until it is empty everywhere.
 */
export function rewrapDocument(
  cipher: Pick<FieldCipher, 'encrypt' | 'decrypt'>,
  currentKid: string,
  table: string,
  rowId: string,
  doc: Row,
): { updates: Row; rewrapped: number; failed: string[] } {
  let rewrapped = 0;
  const failed: string[] = [];

  const visit = (value: unknown, field: string, owner: Row | null): unknown => {
    if (typeof value === 'string') {
      const kid = ENVELOPE.exec(value)?.[1];
      if (!kid || kid === currentKid) return value;
      const context = contextOf(table, rowId, field, owner);
      try {
        const next = cipher.encrypt(cipher.decrypt(value, context), context);
        rewrapped += 1;
        return next;
      } catch {
        failed.push(field);
        return value;
      }
    }
    if (Array.isArray(value)) return value.map((v) => visit(v, field, owner));
    if (value && Object.getPrototypeOf(value) === Object.prototype) {
      const row = value as Row;
      return Object.fromEntries(Object.entries(row).map(([k, v]) => [k, visit(v, k, row)]));
    }
    return value;
  };

  const updates: Row = {};
  for (const [field, value] of Object.entries(doc)) {
    const before = rewrapped;
    const next = visit(value, field, null);
    if (rewrapped > before) updates[field] = next;
  }
  return { updates, rewrapped, failed };
}
