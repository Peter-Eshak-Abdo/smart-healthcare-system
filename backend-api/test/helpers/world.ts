import type { AppRole, StaffPermission } from '@smarthealth/contracts';
import { randomUUID } from 'node:crypto';
import type { Express } from 'express';
import request from 'supertest';
import { buildApp } from '../../src/app.js';
import { createAppDeps, type AppDeps } from '../../src/app-deps.js';
import type { AppEnv } from '../../src/config/env.js';
import { COLLECTIONS } from '../../src/firebase/firestore-types.js';
import { InMemoryRedis } from '../../src/integrations/redis.js';
import type { AuthContextRecord } from '../../src/security/auth-context.js';
import { createLogger } from '../../src/shared/logger.js';
import { FakeDb } from './fake-db.js';
import { createTestEnv } from './keys.js';

export const CLINIC = 'fac-clinic';
export const PHARMACY = 'fac-pharmacy';

interface TestUser {
  id: string;
  role: AppRole;
  aal: 'aal1' | 'aal2';
  ctx: AuthContextRecord;
}

/** A whole backend on an in-memory database, with one signed-in user per bearer token. */
export class World {
  readonly db = new FakeDb();
  readonly redis = new InMemoryRedis();
  readonly deps: AppDeps;
  readonly app: Express;
  private readonly users = new Map<string, TestUser>();

  constructor(opts: { env?: Partial<AppEnv>; deps?: Partial<AppDeps> } = {}) {
    const env = createTestEnv(opts.env);
    this.deps = createAppDeps(env, {
      db: this.db.asFirestore(),
      fbAuth: null,
      storage: null,
      firebaseAdmin: {
        inviteStaffUser: async () => ({ id: randomUUID() }),
        createEmployee: async () => ({ id: randomUUID() }),
        deleteAccount: async () => undefined,
        setCustomClaims: async () => undefined,
        signOutUserGlobal: async () => undefined,
        getUserEmailAndMfa: async () => ({ email: null, phone: null, mfaEnrolled: false }),
        requestPhoneChange: async () => undefined,
        verifyIdToken: async () => {
          throw new Error('not used');
        },
      } as unknown as AppDeps['firebaseAdmin'],
      logger: createLogger('silent'),
      redis: this.redis,
      verifyJwt: async (token) => {
        const user = this.users.get(token);
        if (!user) throw new Error('unknown test token');
        const now = Math.floor(Date.now() / 1000);
        return {
          sub: user.id,
          exp: now + 600,
          iat: now,
          auth_time: now,
          aal: user.aal,
          app_role: user.role,
          account_status: 'active',
          session_epoch: 0,
        };
      },
      authContext: {
        load: async (id) => this.users.get(id)?.ctx ?? null,
        invalidate: async () => undefined,
      },
      ...opts.deps,
    });
    this.app = buildApp(env, { deps: this.deps });
    this.db
      .seed(COLLECTIONS.facilities, CLINIC, { name: 'Clinic', type: 'clinic', is_active: true })
      .seed(COLLECTIONS.facilities, PHARMACY, { name: 'Pharmacy', type: 'pharmacy', is_active: true });
  }

  /** Registers a signed-in user; the returned id doubles as their bearer token. */
  user(role: AppRole, over: Partial<AuthContextRecord> & { aal?: 'aal1' | 'aal2' } = {}): string {
    const id = randomUUID();
    const staff = role === 'doctor' || role === 'pharmacist' || role === 'pharmacy_manager' || role === 'paramedic';
    const facility = role.startsWith('pharma') ? PHARMACY : CLINIC;
    const practitioner = role === 'pharmacy_manager' ? 'pharmacist' : role;
    const { aal = 'aal1', ...ctxOver } = over;
    this.users.set(id, {
      id,
      role,
      aal,
      ctx: {
        userId: id,
        role,
        status: 'active',
        sessionEpoch: 0,
        fullName: `Test ${role}`,
        preferredLocale: 'en',
        practitionerType: staff ? practitioner : null,
        licenseNumber: staff ? 'EG-1' : null,
        licenseStatus: staff ? 'verified' : null,
        licenseExpiresAt: staff ? '2099-01-01T00:00:00Z' : null,
        licenceValid: true,
        specialtyCode: null,
        facilityIds: staff ? [facility] : [],
        ...ctxOver,
      } as AuthContextRecord,
    });
    this.db.seed(COLLECTIONS.users, id, {
      role,
      status: 'active',
      session_epoch: 0,
      full_name: `Test ${role}`,
      email: null,
      phone: null,
      preferred_locale: 'en',
    });
    if (staff) {
      this.db.seed(COLLECTIONS.practitioners, id, {
        practitioner_type: practitioner,
        license_status: 'verified',
        license_expires_at: '2099-01-01',
        specialty_code: null,
        facility_ids: [facility],
        active_facility_id: facility,
      });
    }
    return id;
  }

  /** An employee of a doctor or a pharmacy, with everything switched on unless told otherwise. */
  employee(role: 'secretary' | 'pharmacy_staff', employerId: string, permissions?: StaffPermission[]): string {
    const facility = role === 'secretary' ? CLINIC : PHARMACY;
    const granted = permissions ?? (role === 'secretary' ? ['queue', 'leave', 'payments'] : ['dispense', 'orders', 'inventory', 'cash', 'payments']);
    const id = this.user(role, { employerId, staffPermissions: granted, facilityIds: [facility], licenseNumber: role === 'pharmacy_staff' ? 'EG-2' : null });
    this.db.seed(COLLECTIONS.staffMembers, id, {
      role, employer_id: employerId, facility_id: facility, full_name: `Test ${role}`, email: null, active: true, permissions: granted, license_number: null,
      created_by: employerId, created_at: '2026-01-01T00:00:00.000Z', updated_at: '2026-01-01T00:00:00.000Z',
    });
    return id;
  }

  patient(over: Record<string, unknown> = {}): string {
    const id = this.user('patient');
    this.db.seed(COLLECTIONS.patients, id, {
      mrn: `SH-${id.slice(0, 8).toUpperCase()}`,
      mrn_last4: '0001',
      id_document_type: 'national_id',
      id_document_blind_index: id,
      date_of_birth: '1990-01-01',
      sex: 'female',
      blood_type: 'O+',
      blood_type_source: 'patient_reported',
      blood_type_confirmed_at: null,
      ...over,
    });
    return id;
  }

  grant(
    patientId: string,
    doctorId: string,
    over: { scope?: 'read_only' | 'read_write'; status?: string; expires_at?: string } = {},
  ): string {
    const id = randomUUID();
    this.db.seed(COLLECTIONS.accessGrants, id, {
      patient_id: patientId,
      doctor_id: doctorId,
      scope: 'read_write',
      status: 'active',
      granted_at: '2026-01-01T00:00:00.000Z',
      expires_at: '2099-01-01T00:00:00.000Z',
      ...over,
    });
    return id;
  }

  call(
    method: 'get' | 'post' | 'put' | 'patch' | 'delete',
    path: string,
    as: string,
    body?: object,
    headers: Record<string, string> = {},
  ) {
    const req = request(this.app)[method](`/v1${path}`).set('Authorization', `Bearer ${as}`).set(headers);
    return body ? req.send(body) : req;
  }

  auditActions(): string[] {
    return this.db.rows<{ action: string }>(COLLECTIONS.systemLogs).map((r) => r.action);
  }
}
