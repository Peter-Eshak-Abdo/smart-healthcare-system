import { parseEgyptianNationalId, type EgyptianIdError } from '@smarthealth/contracts';
import { AppError } from './errors.js';

const ID_ERROR_MESSAGES: Record<EgyptianIdError, string> = {
  invalid_national_id: 'Egyptian National ID must be exactly 14 digits',
  invalid_national_id_century: 'Invalid century digit in National ID',
  invalid_national_id_date: 'National ID does not contain a real date of birth',
  invalid_national_id_governorate: 'Invalid governorate code in National ID',
};

/** Validates the structure of a National ID and returns its 14 ASCII digits. */
export function requireEgyptianNationalId(
  nationalId: string,
): Extract<ReturnType<typeof parseEgyptianNationalId>, { ok: true }> {
  const parsed = parseEgyptianNationalId(nationalId);
  if (!parsed.ok) {
    throw new AppError('VALIDATION_FAILED', {
      detail: parsed.error,
      errors: [
        { path: 'id_document_number', code: 'custom', message: ID_ERROR_MESSAGES[parsed.error] },
      ],
    });
  }
  return parsed;
}

/** Validates the National ID, cross-checks the date of birth (E-ID-02) and returns the ASCII digits. */
export function validateEgyptianNationalId(nationalId: string, dateOfBirth: string): string {
  const parsed = requireEgyptianNationalId(nationalId);
  if (parsed.date_of_birth !== dateOfBirth) {
    throw new AppError('VALIDATION_FAILED', {
      detail: 'dob_mismatch_with_national_id',
      errors: [
        {
          path: 'date_of_birth',
          code: 'custom',
          message: 'Date of birth does not match Egyptian National ID',
        },
      ],
    });
  }
  return parsed.value;
}

export function calculateAge(dateOfBirth: string | Date, now: Date = new Date()): number {
  const dob = typeof dateOfBirth === 'string' ? new Date(`${dateOfBirth}T00:00:00Z`) : dateOfBirth;
  let age = now.getUTCFullYear() - dob.getUTCFullYear();
  const monthDiff = now.getUTCMonth() - dob.getUTCMonth();
  if (monthDiff < 0 || (monthDiff === 0 && now.getUTCDate() < dob.getUTCDate())) {
    age -= 1;
  }
  return Math.max(0, age);
}

export function isMinorPatient(dateOfBirth: string | Date, now: Date = new Date()): boolean {
  return calculateAge(dateOfBirth, now) < 16;
}
