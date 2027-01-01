import type { Locale, PosScope } from '@smarthealth/contracts';
import type { AuthLocals } from '../security/auth-context.js';
import type { ValidatedData } from '../middleware/validate.js';

declare global {
  namespace Express {
    interface Locals {
      requestId: string;
      locale: Locale;
      auth?: AuthLocals;
      validated?: ValidatedData;
      idempotencyKey?: string;
      /** The outside till behind an API key. */
      pos?: { pharmacyId: string; scopes: PosScope[] };
    }
  }
}

export {};
