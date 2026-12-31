import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { runDynamicClinicalSafety } from '../../src/ai/clinical/safety-engine.js';
import { getEgyptDrugCatalog, getKnowledgeBase } from '../../src/ai/rag/retriever.js';
import { loadEnv } from '../../src/config/env.js';
import { aad, createFieldCipher } from '../../src/security/crypto/field-cipher.js';
import { createKeyring } from '../../src/security/crypto/keyring.js';
import { validateEgyptianNationalId } from '../../src/shared/egyptian-id.js';
import { generateSyntheticEgyptData, isAllergicTo } from '../../scripts/seed/generate-synthetic-egypt-data.js';
import { EgyptDrugSchema, type EgyptDrug } from '../../scripts/seed/schemas.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const EGYPT_DRUGS_FILE = path.resolve(__dirname, '../../src/ai/datasets/egypt-drugs-dataset.json');

const OFFLINE_ENV = {
  GEMINI_API_KEY: undefined,
  GEMINI_MODEL: 'gemini-2.5-flash',
  GEMINI_EMBEDDING_MODEL: 'gemini-embedding-001',
  GROQ_API_KEY: undefined,
  GROQ_MODEL: 'llama-3.3-70b-versatile',
};

describe('Real Egyptian Drugs Dataset & Synthetic Seeder', () => {
  it('validates real Egyptian drug dataset with 500+ unique SKUs, EGP prices, and active ingredients', () => {
    const raw = JSON.parse(fs.readFileSync(EGYPT_DRUGS_FILE, 'utf8')) as unknown[];
    expect(raw.length).toBeGreaterThanOrEqual(500);

    const ids = new Set<string>();
    const classes = new Set<string>();
    let controlledCount = 0;
    for (const item of raw) {
      const parsed = EgyptDrugSchema.parse(item);
      expect(ids.has(parsed.id)).toBe(false);
      ids.add(parsed.id);
      classes.add(parsed.drugClass);
      expect(parsed.priceEgp).toBeGreaterThan(0);
      expect(parsed.activeIngredients.length).toBeGreaterThan(0);
      if (parsed.isControlled) controlledCount += 1;
    }

    expect(classes.size).toBeGreaterThanOrEqual(15);
    expect(controlledCount).toBeGreaterThan(0);
    expect(getEgyptDrugCatalog().size).toBe(raw.length);
  });

  it('finds real Egyptian medications by both Arabic and English brand/generic names', () => {
    const kb = getKnowledgeBase();

    const augmentinAr = kb.searchDrugs('أوجمنتين', 5);
    expect(augmentinAr.some((d) => d.id === 'drug-amox-clav-1000')).toBe(true);

    const augmentinEn = kb.searchDrugs('Augmentin', 5);
    expect(augmentinEn.some((d) => d.id === 'drug-amox-clav-1000')).toBe(true);

    const panadolAr = kb.searchDrugs('بنادول', 5);
    expect(panadolAr.some((d) => d.id === 'drug-paracetamol-500')).toBe(true);

    const concorAr = kb.searchDrugs('كونكور', 5);
    expect(concorAr.some((d) => d.id === 'drug-bisoprolol-5')).toBe(true);

    const marevanAr = kb.searchDrugs('ماريفان', 5);
    expect(marevanAr.some((d) => d.id === 'drug-warfarin-5')).toBe(true);
  });

  it('detects 0-token Drug-Allergy (Augmentin vs Penicillin) and DDI (Marevan vs Aspocid)', async () => {
    const allergyRes = await runDynamicClinicalSafety(OFFLINE_ENV, {
      proposed: [{ key: 'rx-1', drug_id: 'Augmentin 1g' }],
      current: [],
      allergies: [{ allergen_type: 'drug_class', allergen_code: 'CLS-PENICILLINS', severity: 'severe' }],
      conditions: [],
      locale: 'ar',
    });
    expect(allergyRes.alerts.some((a) => a.type === 'drug_allergy' && a.severity === 'contraindicated')).toBe(true);

    const ddiRes = await runDynamicClinicalSafety(OFFLINE_ENV, {
      proposed: [{ key: 'rx-2', drug_id: 'Aspocid 75mg' }],
      current: [{ key: 'cur-1', drug_id: 'Marevan 5mg', from_restricted_record: false }],
      allergies: [],
      conditions: [],
      locale: 'ar',
    });
    expect(ddiRes.alerts.some((a) => a.type === 'drug_drug' && a.severity === 'major')).toBe(true);
  });

  it('never invents a prescription that the patient is allergic to', () => {
    const { patients, prescriptions } = generateSyntheticEgyptData();
    const catalogue = new Map(
      (JSON.parse(fs.readFileSync(EGYPT_DRUGS_FILE, 'utf8')) as EgyptDrug[]).map((d) => [d.id, d]),
    );
    const allergies = new Map(patients.map((p) => [p.uid, p.allergies]));
    const wrong = prescriptions.flatMap((rx) =>
      rx.items.filter((i) => isAllergicTo(allergies.get(rx.patientUid)!, catalogue.get(i.drugId)!)).map((i) => `${rx.rxNumber} ${i.brandName}`),
    );
    expect(wrong).toEqual([]);
  });

  it('generates deterministic synthetic Egyptian entities with valid National IDs, zero duplicates, and working AES-256-GCM roundtrip', () => {
    const bundle = generateSyntheticEgyptData({
      seed: 2026,
      doctorsCount: 300,
      pharmaciesCount: 100,
      patientsCount: 1000,
      encountersCount: 200,
      prescriptionsCount: 150,
    });

    expect(bundle.doctors).toHaveLength(300);
    expect(bundle.pharmacies).toHaveLength(100);
    expect(bundle.ambulances).toHaveLength(10);
    expect(bundle.patients).toHaveLength(1000);

    const mrns = new Set<string>();
    const emails = new Set<string>();
    const nids = new Set<string>();
    for (const p of bundle.patients) {
      expect(mrns.has(p.mrn)).toBe(false);
      expect(emails.has(p.email)).toBe(false);
      expect(nids.has(p.nationalId)).toBe(false);
      mrns.add(p.mrn);
      emails.add(p.email);
      nids.add(p.nationalId);
      expect(() => validateEgyptianNationalId(p.nationalId, p.dateOfBirth)).not.toThrow();
    }

    const keyring = createKeyring(
      loadEnv({
        APP_ENV: 'test',
        KEK_CURRENT_ID: 'k1',
        KEK_K1: Buffer.alloc(32, 3).toString('base64'),
        BLIND_INDEX_KEY: Buffer.alloc(32, 5).toString('base64'),
      }),
    );
    const cipher = createFieldCipher(keyring);
    const sample = bundle.patients[0]!;
    const meta = aad('patients', 'id_document_number_enc', sample.uid);
    const enc = cipher.encrypt(sample.nationalId, meta);
    expect(enc).not.toContain(sample.nationalId);
    expect(cipher.decrypt(enc, meta)).toBe(sample.nationalId);
  });
});
