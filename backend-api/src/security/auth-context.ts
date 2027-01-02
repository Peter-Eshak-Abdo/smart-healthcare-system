import type { AccountStatus, AppRole, LicenseStatus, StaffPermission } from '@smarthealth/contracts';
import type { Firestore } from 'firebase-admin/firestore';
import type { Redis } from 'ioredis';
import { fresh } from '../firebase/cached-firestore.js';
import {
  COLLECTIONS,
  type PractitionerDoc,
  type StaffMemberDoc,
  type UserDoc,
} from '../firebase/firestore-types.js';
import type { VerifiedClaims } from './jwt.js';
import { EMPLOYEE_ROLES, type Permission } from './permissions.js';

export interface AuthContextRecord {
  userId: string;
  role: AppRole;
  status: AccountStatus;
  sessionEpoch: number;
  /** Sign-ins that were ended one by one (`auth_time`). */
  endedSignIns?: number[];
  fullName: string;
  preferredLocale: 'ar' | 'en';
  practitionerType: 'doctor' | 'pharmacist' | 'paramedic' | null;
  licenseNumber: string | null;
  licenseStatus: LicenseStatus | null;
  licenseExpiresAt: string | null;
  licenceValid: boolean;
  specialtyCode: string | null;
  facilityIds: string[];
  /** The doctor or pharmacy an employee works for; null for everybody else. */
  employerId?: string | null;
  staffPermissions?: StaffPermission[] | null;
}

export interface AuthLocals extends AuthContextRecord {
  claims: VerifiedClaims;
  permissions: ReadonlySet<Permission>;
}

export interface AuthContextService {
  load(userId: string): Promise<AuthContextRecord | null>;
  invalidate(userId: string): Promise<void>;
}

export interface RedisLike {
  get(key: string): Promise<string | null>;
  set(key: string, value: string, mode: 'EX', seconds: number): Promise<unknown>;
  del(...keys: string[]): Promise<number>;
}

function isLicenceValid(
  status: LicenseStatus | null,
  expiresAt: string | null,
): boolean {
  if (status !== 'verified') return false;
  if (!expiresAt) return true;
  const today = new Date().toISOString().slice(0, 10);
  return expiresAt >= today;
}

/** Roles with a licence of their own. A pharmacy manager is a licensed pharmacist. */
export const LICENSED_ROLES: ReadonlySet<AppRole> = new Set(['doctor', 'pharmacist', 'pharmacy_manager', 'paramedic']);

/** Every change of an account or a licence calls `invalidate`; this is for changes made outside the API. */
const KEEP_SECONDS = 300;

export function createAuthContextService(
  db: Firestore,
  redis: Redis | RedisLike | null,
): AuthContextService {
  const source = fresh(db);
  return {
    async load(userId: string): Promise<AuthContextRecord | null> {
      const cacheKey = `authctx:${userId}`;
      if (redis) {
        const cached = await redis.get(cacheKey);
        if (cached) {
          return JSON.parse(cached) as AuthContextRecord;
        }
      }

      const userSnap = await source.collection(COLLECTIONS.users).doc(userId).get();
      if (!userSnap.exists) return null;
      const user = userSnap.data() as UserDoc;

      let prac: PractitionerDoc | null = null;
      // The licence of the doctor covers the secretary, so it must still be valid.
      const staff = EMPLOYEE_ROLES.has(user.role)
        ? ((await source.collection(COLLECTIONS.staffMembers).doc(userId).get()).data() as StaffMemberDoc | undefined)
        : undefined;
      if (staff?.role === 'secretary') {
        const boss = await source.collection(COLLECTIONS.practitioners).doc(staff.employer_id).get();
        prac = (boss.data() as PractitionerDoc | undefined) ?? null;
      } else if (LICENSED_ROLES.has(user.role)) {
        const pracSnap = await source.collection(COLLECTIONS.practitioners).doc(userId).get();
        if (pracSnap.exists) {
          prac = pracSnap.data() as PractitionerDoc;
        }
      }

      const mapped: AuthContextRecord = {
        userId: user.id,
        role: user.role,
        status: user.status,
        sessionEpoch: user.session_epoch ?? 0,
        endedSignIns: user.ended_sign_ins ?? [],
        fullName: user.full_name,
        preferredLocale: user.preferred_locale ?? 'ar',
        practitionerType: staff ? null : (prac?.practitioner_type ?? null),
        licenseNumber: staff ? staff.license_number : (prac?.license_number ?? null),
        licenseStatus: staff ? null : (prac?.license_status ?? null),
        licenseExpiresAt: staff ? null : (prac?.license_expires_at ?? null),
        licenceValid: EMPLOYEE_ROLES.has(user.role)
          ? staff?.active === true &&
            (staff.role === 'pharmacy_staff' || isLicenceValid(prac?.license_status ?? null, prac?.license_expires_at ?? null))
          : isLicenceValid(prac?.license_status ?? null, prac?.license_expires_at ?? null),
        specialtyCode: staff ? null : (prac?.specialty_code ?? null),
        facilityIds: staff ? (staff.facility_id ? [staff.facility_id] : []) : (prac?.facility_ids ?? []),
        employerId: staff?.employer_id ?? null,
        staffPermissions: staff?.permissions ?? null,
      };

      if (redis) {
        await redis.set(cacheKey, JSON.stringify(mapped), 'EX', KEEP_SECONDS);
      }
      return mapped;
    },

    async invalidate(userId: string): Promise<void> {
      if (redis) {
        await redis.del(`authctx:${userId}`);
      }
    },
  };
}
