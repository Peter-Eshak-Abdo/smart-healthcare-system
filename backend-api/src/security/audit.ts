import { createHash, randomUUID } from 'node:crypto';
import type { Firestore } from 'firebase-admin/firestore';
import { fresh } from '../firebase/cached-firestore.js';
import { COLLECTIONS, type SystemLogDoc } from '../firebase/firestore-types.js';
import type { AuthLocals } from './auth-context.js';
import { getRequestId, requestContext } from '../shared/request-context.js';

export interface AuditEntry {
  action: string;
  resourceType: string;
  resourceId?: string | null;
  patientId?: string | null;
  patientMrnLast4?: string | null;
  outcome?: 'success' | 'denied' | 'error';
  reason?: string | null;
  metadata?: Record<string, unknown>;
}

const GENESIS_HASH = '0'.repeat(64);
const VERIFY_PAGE_SIZE = 1000;

/**
 * A checksum that chains the rows, so that a changed or removed row is noticed. It protects no password and nothing is
 * looked up by it: a slow password hash (CodeQL js/insufficient-password-hash) would only slow every request down.
 */
export function computeAuditHash(payload: Omit<SystemLogDoc, 'entry_hash'>): string {
  const material = JSON.stringify({
    seq: payload.seq,
    occurred_at: payload.occurred_at,
    actor_id: payload.actor_id,
    action: payload.action,
    resource_type: payload.resource_type,
    resource_id: payload.resource_id,
    patient_id: payload.patient_id,
    outcome: payload.outcome,
    reason: payload.reason,
    prev_hash: payload.prev_hash,
    metadata: payload.metadata,
    // v2 also covers who acted and from where; v1 rows (no `hash_v`) keep verifying as written.
    ...(payload.hash_v === 2
      ? {
          hash_v: 2,
          id: payload.id,
          actor_name: payload.actor_name,
          actor_role: payload.actor_role,
          patient_mrn_last4: payload.patient_mrn_last4,
          request_id: payload.request_id,
          ip: payload.ip,
          user_agent: payload.user_agent,
        }
      : {}),
  });
  return createHash('sha256').update(material, 'utf8').digest('hex');
}

/**
 * Appends an immutable SHA-256 hash-chained audit entry to Firestore `system_logs`.
 * Never store PHI values inside metadata — IDs, field names, and counts only.
 */
export async function writeAuditLog(
  db: Firestore | null,
  auth: Pick<AuthLocals, 'userId' | 'role' | 'fullName'> | null,
  entry: AuditEntry,
): Promise<void> {
  if (!db) return;

  const ctx = requestContext.getStore();
  const reqId = getRequestId() ?? null;
  const nowIso = new Date().toISOString();
  const logId = randomUUID();

  await db.runTransaction(async (tx) => {
    const metaRef = db.collection(COLLECTIONS.auditMeta).doc('chain_head');
    const metaSnap = await tx.get(metaRef);
    const prevSeq = metaSnap.exists ? Number(metaSnap.data()?.seq ?? 0) : 0;
    const prevHash = metaSnap.exists
      ? String(metaSnap.data()?.last_hash ?? GENESIS_HASH)
      : GENESIS_HASH;

    const seq = prevSeq + 1;
    const baseDoc: Omit<SystemLogDoc, 'entry_hash'> = {
      id: logId,
      seq,
      occurred_at: nowIso,
      actor_id: auth?.userId ?? null,
      actor_name: auth?.fullName ?? null,
      actor_role: auth?.role ?? null,
      action: entry.action,
      resource_type: entry.resourceType,
      resource_id: entry.resourceId ?? null,
      patient_id: entry.patientId ?? null,
      patient_mrn_last4: entry.patientMrnLast4 ?? null,
      outcome: entry.outcome ?? 'success',
      reason: entry.reason ?? null,
      request_id: reqId,
      ip: ctx?.ip ?? null,
      user_agent: ctx?.userAgent ?? null,
      metadata: entry.metadata ?? {},
      prev_hash: prevHash,
      hash_v: 2,
    };

    const entryHash = computeAuditHash(baseDoc);
    const fullDoc: SystemLogDoc = { ...baseDoc, entry_hash: entryHash };

    tx.create(db.collection(COLLECTIONS.systemLogs).doc(logId), fullDoc);
    tx.set(metaRef, {
      seq,
      last_hash: entryHash,
      last_event_id: logId,
      updated_at: nowIso,
    });
  });
}

/** The last entry that a check found in order; the next check can go on from there. */
export interface AuditCheckpoint {
  seq: number;
  hash: string;
  event_id: string | null;
}

/** Follows the chain from the first entry, or from a checkpoint, up to the newest entry. */
export async function verifyAuditChain(
  database: Firestore,
  from?: AuditCheckpoint,
): Promise<{
  verified_at: string;
  last_event_id: string | null;
  status: 'ok' | 'broken';
  broken_at_event_id: string | null;
  checkpoint: AuditCheckpoint | null;
}> {
  const db = fresh(database);
  const verifiedAt = new Date().toISOString();
  const result = (status: 'ok' | 'broken', lastEventId: string | null, brokenAt: string | null) => ({
    verified_at: verifiedAt,
    last_event_id: lastEventId,
    status,
    broken_at_event_id: brokenAt,
    checkpoint: status === 'ok' ? { seq: expectedSeq - 1, hash: expectedPrev, event_id: lastEventId } : null,
  });

  // Read the head first: entries appended while we walk the chain are newer than it, never older.
  const headSnap = await db.collection(COLLECTIONS.auditMeta).doc('chain_head').get();
  const headSeq = headSnap.exists ? Number(headSnap.data()?.seq ?? 0) : 0;
  const headHash = headSnap.exists ? String(headSnap.data()?.last_hash ?? GENESIS_HASH) : null;

  let expectedPrev = from?.hash ?? GENESIS_HASH;
  let expectedSeq = (from?.seq ?? 0) + 1;
  let lastEventId = from?.event_id ?? null;
  let hashAtHead: string | null = headSeq === expectedSeq - 1 ? expectedPrev : null;

  for (;;) {
    const snap = await db
      .collection(COLLECTIONS.systemLogs)
      .where('seq', '>=', expectedSeq)
      .orderBy('seq', 'asc')
      .limit(VERIFY_PAGE_SIZE)
      .get();

    for (const doc of snap.docs) {
      const row = doc.data() as SystemLogDoc;
      const { entry_hash, ...rest } = row;
      lastEventId = row.id;
      if (
        row.seq !== expectedSeq ||
        row.prev_hash !== expectedPrev ||
        computeAuditHash(rest) !== entry_hash
      ) {
        return result('broken', lastEventId, row.id);
      }
      expectedPrev = entry_hash;
      if (row.seq === headSeq) hashAtHead = entry_hash;
      expectedSeq += 1;
    }
    if (snap.size < VERIFY_PAGE_SIZE) break;
  }

  // Deleting the newest entries leaves a chain that is valid but shorter than the recorded head.
  if (headHash !== null && hashAtHead !== headHash) {
    return result('broken', lastEventId, lastEventId);
  }
  return result('ok', lastEventId, null);
}
