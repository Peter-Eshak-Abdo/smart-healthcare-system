import { AppError } from '../shared/errors.js';

/**
 * Practitioners may only act on behalf of a facility they belong to (`practitioners.facility_ids`,
 * already loaded into the auth context). Without this a pharmacist could record dispensations
 * against any facility id and a doctor could open encounters at any clinic.
 *
 * Throws 403 RBAC_FORBIDDEN (detail `facility_membership_required`) when the facility is not a
 * member facility. Run it BEFORE any database access so the denial never leaks facility existence.
 */
export function requireFacilityMembership(
  auth: { facilityIds: readonly string[] },
  facilityId: string,
): void {
  if (!auth.facilityIds.includes(facilityId)) {
    throw new AppError('RBAC_FORBIDDEN', { detail: 'facility_membership_required' });
  }
}
