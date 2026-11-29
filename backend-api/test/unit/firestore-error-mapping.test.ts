import { describe, expect, it } from 'vitest';
import { toAppError } from '../../src/shared/errors.js';

describe('Firestore error mapping', () => {
  it('ABORTED transaction -> 409 CONFLICT_VERSION', () => {
    const e = toAppError(Object.assign(new Error('Transaction aborted'), { code: 10 }));
    expect(e.code).toBe('CONFLICT_VERSION');
    expect(e.status).toBe(409);
  });

  it('missing composite index is a server error, not "someone else edited the record"', () => {
    const e = toAppError(
      Object.assign(new Error('9 FAILED_PRECONDITION: The query requires an index. You can create it here: …'), {
        code: 9,
      }),
    );
    expect(e.code).not.toBe('CONFLICT_VERSION');
    expect(e.status).toBe(500);
  });
});
