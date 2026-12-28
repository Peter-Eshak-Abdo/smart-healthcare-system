import {
  FieldPath,
  type Firestore,
  type QueryDocumentSnapshot,
  type QuerySnapshot,
} from 'firebase-admin/firestore';
import { COLLECTIONS, type BiometricTemplateDoc } from './firestore-types.js';

export function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length === 0 || a.length !== b.length) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i += 1) {
    const x = a[i] ?? 0;
    const y = b[i] ?? 0;
    dot += x * y;
    normA += x * x;
    normB += y * y;
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom === 0 ? 0 : dot / denom;
}

const MATCH_PAGE_SIZE = 500;

export interface FaceCandidateMatch {
  patient_id: string;
  score: number;
}

/**
 * Matches transformed orthogonal face templates in Firestore `biometric_templates`
 * using cosine similarity cleanly without pgvector.
 */
export async function matchFaceTemplates(
  db: Firestore,
  vector: number[],
  opts: {
    keyVersion: number;
    /** Vectors from another model are not comparable and are skipped. */
    modelVersion?: string;
    limit?: number;
  },
): Promise<FaceCandidateMatch[]> {
  const base = db
    .collection(COLLECTIONS.biometricTemplates)
    .where('status', '==', 'active')
    .where('key_version', '==', opts.keyVersion)
    .orderBy(FieldPath.documentId());

  // Read every template in pages. A fixed limit silently made later patients unidentifiable and,
  // worse, could report a lookalike as the best match because the real patient was never compared.
  const bestByPatient = new Map<string, number>();
  let cursor: QueryDocumentSnapshot | null = null;
  for (;;) {
    const page: QuerySnapshot = await (cursor ? base.startAfter(cursor) : base)
      .limit(MATCH_PAGE_SIZE)
      .get();
    for (const doc of page.docs) {
      const t = doc.data() as BiometricTemplateDoc;
      if (opts.modelVersion !== undefined && t.model_version !== opts.modelVersion) continue;
      const score = cosineSimilarity(vector, t.transformed_vector ?? []);
      const prev = bestByPatient.get(t.patient_id);
      if (prev === undefined || score > prev) {
        bestByPatient.set(t.patient_id, score);
      }
    }
    if (page.size < MATCH_PAGE_SIZE) break;
    cursor = page.docs[page.docs.length - 1]!;
  }

  return [...bestByPatient.entries()]
    .map(([patient_id, score]) => ({ patient_id, score }))
    .sort((a, b) => b.score - a.score)
    .slice(0, opts.limit ?? 5);
}

/**
 * Erases every stored face vector of a patient (consent withdrawal, Law 151/2020). A tombstone without
 * biometric data stays so the audit trail can still show that a template existed.
 */
export async function eraseFaceTemplates(
  db: Firestore,
  patientId: string,
  nowIso: string = new Date().toISOString(),
): Promise<number> {
  const snap = await db
    .collection(COLLECTIONS.biometricTemplates)
    .where('patient_id', '==', patientId)
    .get();
  const batch = db.batch();
  for (const doc of snap.docs) {
    const existing = doc.data() as BiometricTemplateDoc;
    batch.update(doc.ref, {
      status: 'deleted',
      deleted_at: existing.deleted_at ?? nowIso,
      transformed_vector: [],
    });
  }
  await batch.commit();
  return snap.size;
}
