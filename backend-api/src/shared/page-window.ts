import type { PageMeta } from '@smarthealth/contracts';
import { z } from 'zod';
import { AppError } from './errors.js';
import { decodeCursor, encodeCursor } from './pagination.js';

/**
 * Contract-shaped pagination (`{ data, page: { next_cursor, has_more } }`) for list routes.
 *
 * Routes request `windowSize()` ordered rows from the database, filter in memory if needed, then
 * `toPage()` slices one page. The cursor is the HMAC-signed `shared/pagination` cursor carrying the
 * next offset, so clients cannot forge one; its content stays opaque, which lets a route move to a
 * true keyset cursor later without any client change.
 */

/** Hard ceiling on how many rows a single list call may scan (offset + limit + 1). */
export const MAX_PAGE_WINDOW = 1000;

const OFFSET_CURSOR_ID = 'offset';
const LimitSchema = z.coerce.number().int().min(1).max(100);

export interface PageParams {
  limit: number;
  offset: number;
  hmacKey: Buffer;
}

/**
 * Reads `limit` / `cursor` from a validated query (or the raw Express query).
 * `defaultLimit` preserves the page size of endpoints that never accepted a `limit`.
 */
export function readPageParams(rawQuery: unknown, hmacKey: Buffer, defaultLimit = 20): PageParams {
  const q = (rawQuery ?? {}) as { limit?: unknown; cursor?: unknown };
  const parsed = q.limit === undefined ? { success: true as const, data: defaultLimit } : LimitSchema.safeParse(q.limit);
  if (!parsed.success) throw new AppError('VALIDATION_FAILED', { detail: 'invalid_limit' });
  const limit = parsed.data;

  let offset = 0;
  if (typeof q.cursor === 'string' && q.cursor.length > 0) {
    const payload = decodeCursor(q.cursor, hmacKey);
    const n = Number(payload.t);
    if (payload.id !== OFFSET_CURSOR_ID || !Number.isInteger(n) || n < 0) {
      throw new AppError('VALIDATION_FAILED', { detail: 'invalid_cursor' });
    }
    offset = n;
  }
  if (offset + limit + 1 > MAX_PAGE_WINDOW) {
    throw new AppError('VALIDATION_FAILED', { detail: 'cursor_out_of_range' });
  }
  return { limit, offset, hmacKey };
}

/** How many rows to request so both the page and `has_more` can be decided. */
export function windowSize(p: Pick<PageParams, 'limit' | 'offset'>): number {
  return p.offset + p.limit + 1;
}

export function pageMeta(totalRows: number, p: PageParams): PageMeta {
  const end = p.offset + p.limit;
  const hasMore = totalRows > end;
  return {
    next_cursor: hasMore ? encodeCursor({ t: String(end), id: OFFSET_CURSOR_ID }, p.hmacKey) : null,
    has_more: hasMore,
  };
}

/** Slices one page from an ordered window of rows, in the contract's `{ data, page }` shape. */
export function toPage<T>(rows: readonly T[], p: PageParams): { data: T[]; page: PageMeta } {
  return { data: rows.slice(p.offset, p.offset + p.limit), page: pageMeta(rows.length, p) };
}
