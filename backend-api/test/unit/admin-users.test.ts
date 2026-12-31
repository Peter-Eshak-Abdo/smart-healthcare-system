import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { COLLECTIONS } from '../../src/firebase/firestore-types.js';
import { writeAuditLog } from '../../src/security/audit.js';
import { World } from '../helpers/world.js';

/** The live system has far more users than one page: nobody may disappear behind the first hundred. */
describe('finding people among many users', () => {
  let w: World;
  let admin: string;
  const add = (id: string, created_at: string, license_status: string, status = 'active') => {
    w.db.seed(COLLECTIONS.users, id, { id, role: 'doctor', status, session_epoch: 0, full_name: `Dr ${id}`, email: `${id}@clinic.eg`, created_at });
    w.db.seed(COLLECTIONS.practitioners, id, {
      practitioner_type: 'doctor', license_number: 'EG-1', license_status, license_expires_at: '2099-01-01', specialty_code: null,
    });
  };
  const list = async (query: string) => {
    const { status, body } = await w.call('get', `/admin/users?${query}`, admin);
    expect(status).toBe(200);
    return (body.data as { id: string }[]).map((u) => u.id);
  };

  beforeEach(() => {
    w = new World();
    admin = w.user('admin');
    for (let i = 0; i < 620; i++) {
      w.db.seed(COLLECTIONS.users, `p${i}`, { id: `p${i}`, role: 'patient', status: 'active', full_name: `Patient ${i}`, email: `p${i}@mail.eg` });
    }
    add('newer', '2026-12-02T00:00:00Z', 'pending');
    add('older', '2026-12-01T00:00:00Z', 'pending');
    add('closed', '2026-11-01T00:00:00Z', 'pending', 'deactivated');
    add('done', '2026-11-01T00:00:00Z', 'verified');
  });

  it('lists every licence that waits, the longest wait first', async () => {
    expect(await list('license_status=pending&status=active&limit=100')).toEqual(['older', 'newer']);
    expect(await list('license_status=pending&role=pharmacist&limit=100')).toEqual([]);
  });

  it('finds a complete e-mail address wherever the account stands', async () => {
    expect(await list('query=Newer@clinic.eg')).toEqual(['newer']);
  });
});

/** Reading the whole log for every page view used up the free daily reads of the database. */
describe('checking the audit log', () => {
  afterEach(() => vi.useRealTimers());

  it('reads only new entries between two whole checks, and a broken log from the start every time', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2027-01-02T10:00:00Z') });
    const w = new World();
    const admin = w.user('admin');
    const status = async (query = '') => (await w.call('get', `/admin/audit-integrity${query}`, admin)).body.status as string;
    await writeAuditLog(w.db.asFirestore(), null, { action: 'A', resourceType: 't' });
    await writeAuditLog(w.db.asFirestore(), null, { action: 'B', resourceType: 't' });
    expect(await status()).toBe('ok');

    const [first] = w.db.rows<{ id: string }>(COLLECTIONS.systemLogs);
    const entry = w.db.collection(COLLECTIONS.systemLogs).doc(first!.id);
    await entry.update({ action: 'X' });
    expect(await status()).toBe('ok');
    // The button of the audit page, and the check twelve hours later, read every entry.
    expect(await status('?full=true')).toBe('broken');
    expect(await status()).toBe('broken');

    await entry.update({ action: 'A' });
    expect(await status()).toBe('ok');
    await entry.update({ action: 'X' });
    vi.setSystemTime(new Date('2027-01-02T22:00:01Z'));
    expect(await status()).toBe('broken');
  });

  it('notices a new entry that was changed, or removed, without a whole check', async () => {
    const w = new World();
    const admin = w.user('admin');
    const check = async () => (await w.call('get', '/admin/audit-integrity', admin)).body;
    const db = w.db.asFirestore();
    for (const action of ['A', 'B']) await writeAuditLog(db, null, { action, resourceType: 't' });
    const first = await check();
    await writeAuditLog(db, null, { action: 'C', resourceType: 't' });
    const second = await check();
    expect([first.status, second.status]).toEqual(['ok', 'ok']);
    expect(second.full_check_at).toBe(first.full_check_at);

    await writeAuditLog(db, null, { action: 'D', resourceType: 't' });
    const last = w.db.rows<{ id: string; action: string }>(COLLECTIONS.systemLogs).find((r) => r.action === 'D')!;
    await w.db.collection(COLLECTIONS.systemLogs).doc(last.id).delete();
    expect((await check()).status).toBe('broken');
  });
});
