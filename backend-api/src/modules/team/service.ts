import type { StaffMember, StaffPermission } from '@smarthealth/contracts';
import type { AppDeps } from '../../app-deps.js';
import { requireDb } from '../../firebase/firestore-helpers.js';
import { COLLECTIONS, type StaffMemberDoc, type UserDoc } from '../../firebase/firestore-types.js';
import { writeAuditLog } from '../../security/audit.js';
import type { AuthLocals } from '../../security/auth-context.js';
import { aad } from '../../security/crypto/field-cipher.js';
import { AppError } from '../../shared/errors.js';
import { mapFirebaseAuthError } from '../auth/register.js';

const MAX_TEAM = 30;

export const toMember = (s: StaffMemberDoc): StaffMember => ({
  id: s.id, role: s.role, full_name: s.full_name, email: s.email, active: s.active, permissions: s.permissions, license_number: s.license_number, created_at: s.created_at,
});

export async function listTeam(deps: AppDeps, employerId: string, role: StaffMemberDoc['role']): Promise<StaffMemberDoc[]> {
  const snap = await requireDb(deps).collection(COLLECTIONS.staffMembers).where('employer_id', '==', employerId).get();
  return snap.docs
    .map((d) => d.data() as StaffMemberDoc)
    .filter((s) => s.role === role)
    .sort((a, b) => Number(b.active) - Number(a.active) || a.full_name.localeCompare(b.full_name, 'ar'));
}

/** The doctor or pharmacy manager answers for the people they add, so no administrator has to approve them. */
export async function addMember(
  deps: AppDeps,
  auth: AuthLocals,
  input: {
    role: StaffMemberDoc['role']; employerId: string; facilityId: string | null; email: string; password: string; full_name: string; phone?: string; permissions: StaffPermission[]; license_number?: string | null;
  },
): Promise<StaffMemberDoc> {
  const db = requireDb(deps);
  if ((await listTeam(deps, input.employerId, input.role)).length >= MAX_TEAM) throw new AppError('VALIDATION_FAILED', { detail: 'team_is_full' });
  let id: string;
  try {
    ({ id } = await deps.firebaseAdmin.createEmployee({ email: input.email, password: input.password, fullName: input.full_name, role: input.role, facilityId: input.facilityId }));
  } catch (err) {
    throw mapFirebaseAuthError(err) ?? err;
  }
  const now = new Date().toISOString();
  const member: StaffMemberDoc = {
    id, role: input.role, employer_id: input.employerId, facility_id: input.facilityId, full_name: input.full_name, email: input.email, active: true, permissions: input.permissions,
    license_number: input.license_number ?? null, created_by: auth.userId, created_at: now, updated_at: now,
  };
  try {
    const batch = db.batch();
    batch.set(db.collection(COLLECTIONS.users).doc(id), {
      id, role: input.role, status: 'active', session_epoch: 0, full_name: input.full_name, email: input.email, phone: null,
      phone_enc: input.phone ? deps.fieldCipher.encrypt(input.phone, aad('users', 'phone_enc', id)) : null, preferred_locale: 'ar', created_at: now, updated_at: now,
    } satisfies UserDoc);
    batch.set(db.collection(COLLECTIONS.staffMembers).doc(id), member);
    await batch.commit();
  } catch (err) {
    // Without its documents the account could never sign in, and its e-mail address would stay taken.
    await deps.firebaseAdmin.deleteAccount(id).catch(() => undefined);
    throw err;
  }
  await writeAuditLog(db, auth, { action: 'STAFF_MEMBER_ADDED', resourceType: 'staff_member', resourceId: id, metadata: { role: input.role, permissions: input.permissions } });
  return member;
}

export async function updateMember(
  deps: AppDeps,
  auth: AuthLocals,
  employerId: string,
  staffId: string,
  patch: { active?: boolean; permissions?: StaffPermission[] },
  allowed: readonly StaffPermission[],
): Promise<StaffMemberDoc> {
  const db = requireDb(deps);
  const ref = db.collection(COLLECTIONS.staffMembers).doc(staffId);
  const member = (await ref.get()).data() as StaffMemberDoc | undefined;
  if (!member || member.employer_id !== employerId) throw new AppError('RESOURCE_NOT_FOUND');
  if (patch.permissions?.some((p) => !allowed.includes(p))) throw new AppError('VALIDATION_FAILED', { detail: 'permission_not_for_role' });
  const next = { ...member, ...patch, updated_at: new Date().toISOString() };
  await ref.set(next);
  if (patch.active === false) await deps.firebaseAdmin.signOutUserGlobal(staffId).catch(() => undefined);
  await deps.authContext.invalidate(staffId);
  await writeAuditLog(db, auth, {
    action: 'STAFF_MEMBER_UPDATED', resourceType: 'staff_member', resourceId: staffId, metadata: { active: next.active, permissions: next.permissions },
  });
  return next;
}
