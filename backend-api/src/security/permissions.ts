import type { AppRole, StaffPermission } from '@smarthealth/contracts';

export type Permission =
  | 'profile:read:self'
  | 'profile:update:self'
  | 'patient_record:read:self'
  | 'patient_record:read:granted'
  | 'patient_record:write:granted'
  | 'critical_info:read:self'
  | 'emergency_contact:manage:self'
  | 'access_grant:manage:self'
  | 'access_log:read:self'
  | 'biometric:enroll:self'
  | 'biometric:delete:self'
  | 'prescription:read:self'
  | 'prescription:check'
  | 'prescription:create'
  | 'prescription:cancel:own'
  | 'prescription:verify'
  | 'prescription:dispense'
  | 'emergency:identify'
  | 'emergency_profile:read:session'
  | 'emergency_contact:read:session'
  | 'assistant:use'
  | 'appointment:manage:self'
  | 'medication:manage:self'
  | 'appointment:manage:clinic'
  | 'user:manage'
  | 'role:assign'
  | 'license:manage'
  | 'facility:manage'
  | 'audit:read'
  | 'emergency_session:review'
  | 'drug_catalog:read'
  | 'drug_catalog:manage'
  | 'system:manage'
  | 'payment:pay:self'
  | 'order:manage:self'
  /** The line of a clinic, walk-ins and representatives. */
  | 'clinic:queue'
  | 'clinic:leave'
  /** Checking transfers, taking cash and sending refunds, for a clinic or a pharmacy. */
  | 'payment:desk'
  /** Prices, team and settings of the doctor's own clinic. */
  | 'clinic:manage'
  | 'formulary:manage'
  | 'pharmacy:orders'
  | 'pharmacy:inventory'
  | 'pharmacy:shift'
  /** Team, prices, areas, connections and money of a pharmacy. */
  | 'pharmacy:manage'
  | 'finance:audit';

const PHARMACIST = [
  'profile:read:self',
  'profile:update:self',
  'prescription:verify',
  'prescription:dispense',
  'drug_catalog:read',
  'pharmacy:orders',
  'pharmacy:inventory',
  'pharmacy:shift',
  'payment:desk',
] as const satisfies readonly Permission[];

export const ROLE_PERMISSIONS = {
  patient: [
    'profile:read:self',
    'profile:update:self',
    'patient_record:read:self',
    'critical_info:read:self',
    'emergency_contact:manage:self',
    'access_grant:manage:self',
    'access_log:read:self',
    'biometric:enroll:self',
    'biometric:delete:self',
    'prescription:read:self',
    'assistant:use',
    'appointment:manage:self',
    'medication:manage:self',
    'drug_catalog:read',
    'payment:pay:self',
    'order:manage:self',
  ],
  doctor: [
    'profile:read:self',
    'profile:update:self',
    'patient_record:read:granted',
    'patient_record:write:granted',
    'prescription:check',
    'prescription:create',
    'prescription:cancel:own',
    'appointment:manage:clinic',
    'drug_catalog:read',
    'clinic:queue',
    'clinic:leave',
    'payment:desk',
    'clinic:manage',
    'formulary:manage',
  ],
  // No permission here reaches a diagnosis, a note or a prescription.
  secretary: ['profile:read:self', 'profile:update:self', 'clinic:queue', 'clinic:leave', 'payment:desk'],
  pharmacist: PHARMACIST,
  pharmacy_manager: [...PHARMACIST, 'pharmacy:manage'],
  pharmacy_staff: PHARMACIST,
  paramedic: [
    'profile:read:self',
    'profile:update:self',
    'emergency:identify',
    'emergency_profile:read:session',
    'emergency_contact:read:session',
  ],
  admin: [
    'profile:read:self',
    'profile:update:self',
    'user:manage',
    'role:assign',
    'license:manage',
    'audit:read',
    'emergency_session:review',
    'facility:manage',
    'drug_catalog:read',
    'drug_catalog:manage',
    'system:manage',
    'finance:audit',
  ],
} as const satisfies Record<AppRole, readonly Permission[]>;

export const STAFF_ROLES: ReadonlySet<AppRole> = new Set([
  'doctor',
  'secretary',
  'pharmacist',
  'pharmacy_manager',
  'pharmacy_staff',
  'paramedic',
  'admin',
]);

/** Accounts that a doctor or a pharmacy manager made. They have no licence of their own to check. */
export const EMPLOYEE_ROLES: ReadonlySet<AppRole> = new Set(['secretary', 'pharmacy_staff']);

const NEEDS: Partial<Record<Permission, StaffPermission>> = {
  'clinic:queue': 'queue',
  'clinic:leave': 'leave',
  'prescription:verify': 'dispense',
  'prescription:dispense': 'dispense',
  'pharmacy:orders': 'orders',
  'pharmacy:inventory': 'inventory',
};

/** An employee can do what the role allows and the employer has switched on. */
export function permissionsFor(role: AppRole, granted: readonly StaffPermission[] | null): ReadonlySet<Permission> {
  const all: readonly Permission[] = ROLE_PERMISSIONS[role];
  if (!EMPLOYEE_ROLES.has(role)) return new Set(all);
  const has = new Set(granted ?? []);
  return new Set(
    all.filter((p) => {
      if (p === 'payment:desk') return has.has('payments') || has.has('cash');
      const need = NEEDS[p];
      return need === undefined || has.has(need);
    }),
  );
}
