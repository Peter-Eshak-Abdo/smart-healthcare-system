import { beforeEach, describe, expect, it } from 'vitest';
import { COLLECTIONS } from '../../src/firebase/firestore-types.js';
import { World } from '../helpers/world.js';

/** Nobody becomes an admin on one person's word: a second admin has to approve. */
describe('changing a user’s role', () => {
  let w: World;
  let asking: string;
  let target: string;
  const roleOf = (id: string) => w.db.row(COLLECTIONS.users, id)?.role;

  beforeEach(() => {
    w = new World();
    asking = w.user('admin');
    target = w.user('doctor');
    w.db.seed(COLLECTIONS.users, target, { id: target, role: 'doctor', status: 'active', session_epoch: 0 });
  });

  const ask = (id = target) =>
    w.call('patch', `/admin/users/${id}/role`, asking, { role: 'admin', reason: 'joins the IT team' });

  it('waits for a second admin, and the one who asked cannot approve', async () => {
    const { status, body } = await ask();
    expect(status).toBe(202);
    const approve = (as: string) => w.call('post', `/admin/approvals/${body.pending_approval_id}/approve`, as);

    const own = await approve(asking);
    expect([own.status, own.body.detail]).toEqual([403, 'two_person_rule_requires_second_admin']);
    expect((await approve(w.user('doctor'))).status).toBe(403);
    expect(roleOf(target)).toBe('doctor');

    expect((await approve(w.user('admin'))).status).toBe(200);
    expect(roleOf(target)).toBe('admin');
  });

  it('is refused for your own account', async () => {
    const res = await ask(asking);
    expect([res.status, res.body.detail]).toEqual([403, 'cannot_change_own_role']);
  });
});
