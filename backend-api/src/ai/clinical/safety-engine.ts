import type { Firestore } from 'firebase-admin/firestore';
import type { AppEnv } from '../../config/env.js';
import type {
  ClinicalCheckInput,
  InternalClinicalCheckResponse,
} from '../../integrations/ai-client.js';
import { getKnowledgeBase, normalizeText, type DrugDatasetEntry } from '../rag/retriever.js';
import { recordAiTelemetry } from '../telemetry.js';
import {
  ALLERGY_CLASSES,
  DUPLICATE_CLASSES,
  allergenCodesFromText,
  canonicalIngredient,
  classesOfIngredient,
  findClassInteractions,
  labelOfCode,
} from './drug-classes.js';

type AlertSeverity = 'minor' | 'moderate' | 'major' | 'contraindicated';
type ClinicalAlert = InternalClinicalCheckResponse['alerts'][number];

const SEVERITY_RANK: Record<AlertSeverity, number> = {
  contraindicated: 4,
  major: 3,
  moderate: 2,
  minor: 1,
};

function mergeAlert(bucket: Map<string, ClinicalAlert>, candidate: ClinicalAlert): void {
  const existing = bucket.get(candidate.alert_key);
  if (!existing) {
    bucket.set(candidate.alert_key, candidate);
    return;
  }
  const itemKeys = Array.from(new Set([...existing.item_keys, ...candidate.item_keys]));
  const relatedKeys = Array.from(new Set([...existing.related_keys, ...candidate.related_keys]));
  const chosen =
    SEVERITY_RANK[candidate.severity] > SEVERITY_RANK[existing.severity] ? candidate : existing;
  bucket.set(candidate.alert_key, {
    ...chosen,
    item_keys: itemKeys,
    related_keys: relatedKeys,
    from_restricted_record: Boolean(
      existing.from_restricted_record || candidate.from_restricted_record,
    ),
  });
}

function resolveDrugFromKb(drugIdOrName: string): DrugDatasetEntry | undefined {
  return getKnowledgeBase().findDrugByQuery(drugIdOrName);
}

type Severity = ClinicalCheckInput['allergies'][number]['severity'];

const isSevere = (s: Severity) => s === 'severe' || s === 'anaphylaxis';

const SEVERITY_AR: Record<Severity, string> = {
  mild: 'خفيفة',
  moderate: 'متوسطة',
  severe: 'شديدة',
  anaphylaxis: 'صدمة تحسسية',
};

/** Groups of creams, drops and supplements where the same ingredient twice is not a dose problem. */
const LOW_RISK_GROUPS = new Set([
  'CLS-DERMATOLOGY', 'CLS-VITAMINS-NEURO', 'CLS-OPHTHALMOLOGY', 'CLS-GASTROINTESTINAL', 'CLS-PEDIATRIC', 'CLS-RESPIRATORY',
]);

/**
 * Deterministic medication safety: interactions, allergies, duplicates and conditions. No LLM takes
 * part, not even to word the advice (SD-05). Anything the engine cannot check is reported as
 * `partial` or as an explicit alert, never silently skipped.
 */
export async function runDynamicClinicalSafety(
  _env: Partial<AppEnv>,
  input: ClinicalCheckInput & { db?: Firestore | null; role?: string },
): Promise<InternalClinicalCheckResponse> {
  const t0 = Date.now();
  const kb = getKnowledgeBase();
  const alerts = new Map<string, ClinicalAlert>();
  const add = (alert: Omit<ClinicalAlert, 'related_keys' | 'from_restricted_record'> & Partial<ClinicalAlert>) =>
    mergeAlert(alerts, { related_keys: [], from_restricted_record: false, ...alert });

  const proposed = input.proposed.map((p) => ({ ...p, drug: resolveDrugFromKb(p.drug_id) }));
  const current = input.current.map((c) => ({ ...c, drug: resolveDrugFromKb(c.drug_id) }));
  const unmapped = [...proposed, ...current].filter((d) => !d.drug).map((d) => d.drug_id);

  const checkInteractions = (
    d1: DrugDatasetEntry,
    d2: DrugDatasetEntry,
    keys: Pick<ClinicalAlert, 'item_keys' | 'related_keys' | 'from_restricted_record'>,
  ) => {
    for (const a of d1.active_ingredients) {
      for (const b of d2.active_ingredients) {
        if (a === b) continue;
        const alertKey = `DD:${[a, b].sort().join(':')}`;
        const title = {
          en: `Drug interaction (${d1.generic_name} + ${d2.generic_name})`,
          ar: `تداخل دوائي (${d1.generic_name_ar} + ${d2.generic_name_ar})`,
        };
        const exact = kb.ddiRules.filter(
          (r) =>
            (r.ingredient_a === a && r.ingredient_b === b) || (r.ingredient_a === b && r.ingredient_b === a),
        );
        for (const r of exact) {
          add({
            alert_key: alertKey,
            type: 'drug_drug',
            severity: r.severity,
            ...keys,
            rule_id: r.rule_id,
            title,
            message: { en: r.mechanism_en, ar: r.mechanism_ar },
            management: {
              en: `${r.management_en}${r.alternatives_en.length ? ` Alternatives: ${r.alternatives_en.join(', ')}.` : ''}`,
              ar: `${r.management_ar}${r.alternatives_ar.length ? ` البدائل المقترحة: ${r.alternatives_ar.join('، ')}.` : ''}`,
            },
            source: 'rules:ingredient-pair',
          });
        }
        if (exact.length > 0) continue;
        for (const r of findClassInteractions(a, b)) {
          add({
            alert_key: alertKey,
            type: 'drug_drug',
            severity: r.severity,
            ...keys,
            rule_id: r.id,
            title,
            message: r.message,
            management: r.management,
            source: 'rules:class-pair',
          });
        }
      }
    }
  };

  const checkDuplicates = (
    d1: DrugDatasetEntry,
    d2: DrugDatasetEntry,
    keys: Pick<ClinicalAlert, 'item_keys' | 'related_keys' | 'from_restricted_record'>,
    withCurrent: boolean,
  ) => {
    const lowRisk = [d1, d2].some((d) => d.drug_classes.every((c) => LOW_RISK_GROUPS.has(c)));
    const shared = lowRisk ? [] : d1.active_ingredients.filter((i) => d2.active_ingredients.includes(i));
    // Prescribing the medicine a patient already takes is usually a renewal: say so, don't block it.
    const renewal = withCurrent && d1.id === d2.id;
    for (const ing of shared) {
      const name = labelOfCode(ing);
      add({
        alert_key: `DUP:${ing}`,
        type: 'duplicate_therapy',
        severity: renewal ? 'moderate' : 'major',
        ...keys,
        rule_id: 'DUP-INGREDIENT',
        title: { en: `Same active ingredient twice (${name.en})`, ar: `نفس المادة الفعالة مرتين (${name.ar})` },
        message: renewal
          ? { en: 'The patient already takes this medicine.', ar: 'المريض بياخد الدواء ده حالياً.' }
          : { en: 'Taking both adds up to a higher dose.', ar: 'أخد الاتنين مع بعض بيزود الجرعة الكلية.' },
        management: renewal
          ? { en: 'Fine as a renewal; make sure the courses do not overlap.', ar: 'مقبول كتجديد؛ تأكد إن المدد مش متداخلة.' }
          : { en: 'Keep one product, or replace the current one.', ar: 'اكتفِ بمنتج واحد أو استبدل الحالي.' },
        source: 'rules:duplicate-ingredient',
      });
    }
    if (shared.length > 0) return;
    for (const cls of d1.drug_classes) {
      if (!DUPLICATE_CLASSES.has(cls) || !d2.drug_classes.includes(cls)) continue;
      const name = labelOfCode(cls);
      add({
        alert_key: `DUP:${cls}`,
        type: 'duplicate_therapy',
        severity: 'major',
        ...keys,
        rule_id: `DUP-${cls}`,
        title: { en: `Duplicate therapy (${name.en})`, ar: `تكرار دوائي من نفس المجموعة (${name.ar})` },
        message: withCurrent
          ? { en: `The patient already takes a medicine from this class.`, ar: 'المريض بياخد حالياً دواء من نفس المجموعة.' }
          : { en: 'Two prescribed items belong to the same class.', ar: 'صنفين في الروشتة من نفس المجموعة الدوائية.' },
        management: {
          en: 'Keep only one agent from this class unless clinically justified.',
          ar: 'يفضل الاكتفاء بدواء واحد فقط من نفس المجموعة.',
        },
        source: 'rules:duplicate-class',
      });
    }
  };

  const allergies = input.allergies.map((al) => {
    const text = normalizeText(al.allergen_text ?? '');
    const code = al.allergen_code?.toUpperCase() ?? '';
    const codes = /^(CLS|ING)-/.test(code)
      ? [code.startsWith('ING-') ? canonicalIngredient(code) : code]
      : allergenCodesFromText(text || normalizeText(code), resolveDrugFromKb);
    return { ...al, codes };
  });

  for (const [i, p] of proposed.entries()) {
    if (!p.drug) continue;
    const drug = p.drug;

    for (const other of proposed.slice(i + 1)) {
      if (!other.drug) continue;
      const keys = { item_keys: [p.key, other.key], related_keys: [], from_restricted_record: false };
      checkInteractions(drug, other.drug, keys);
      checkDuplicates(drug, other.drug, keys, false);
    }
    for (const cur of current) {
      if (!cur.drug) continue;
      const keys = {
        item_keys: [p.key],
        related_keys: [cur.key],
        from_restricted_record: cur.from_restricted_record,
      };
      checkInteractions(drug, cur.drug, keys);
      checkDuplicates(drug, cur.drug, keys, true);
    }

    for (const al of allergies) {
      const recorded = { en: `recorded ${al.severity} allergy`, ar: `حساسية مسجلة (${SEVERITY_AR[al.severity]})` };
      for (const code of al.codes) {
        const name = labelOfCode(code);
        if (drug.active_ingredients.includes(code)) {
          add({
            alert_key: `DA:${code}`,
            type: 'drug_allergy',
            severity: isSevere(al.severity) ? 'contraindicated' : 'major',
            item_keys: [p.key],
            rule_id: 'ALG-DIRECT-001',
            title: { en: `Allergy to ${name.en}`, ar: `حساسية من ${name.ar}` },
            message: {
              en: `The patient has a ${recorded.en} to ${name.en}, which is in this medicine.`,
              ar: `المريض عنده ${recorded.ar} من ${name.ar} الموجودة في الدواء ده.`,
            },
            management: {
              en: 'Do not prescribe; choose an alternative from another class.',
              ar: 'ممنوع الصرف؛ اختر بديلاً من مجموعة دوائية أخرى.',
            },
            source: 'rules:allergy',
          });
          continue;
        }

        const allergyClasses = code.startsWith('CLS-')
          ? [code]
          : classesOfIngredient(code).filter((c) => ALLERGY_CLASSES.has(c) || c === 'CLS-ANTIPLATELETS');
        for (const cls of allergyClasses) {
          const label = labelOfCode(cls);
          const sameClass = drug.drug_classes.includes(cls) && (code === cls || ALLERGY_CLASSES.has(cls));
          if (sameClass) {
            add({
              alert_key: `DAC:${cls}`,
              type: 'drug_allergy',
              severity: isSevere(al.severity) ? 'contraindicated' : 'major',
              item_keys: [p.key],
              rule_id: 'ALG-CLASS-DIRECT',
              title: { en: `Class allergy (${label.en})`, ar: `حساسية من مجموعة (${label.ar})` },
              message: {
                en: `This medicine belongs to ${label.en}, and the patient has a ${recorded.en} to it.`,
                ar: `الدواء من مجموعة ${label.ar} والمريض عنده ${recorded.ar} منها.`,
              },
              management: {
                en: 'Avoid prescribing and select a safe alternative class.',
                ar: 'تجنب وصف هذا الدواء واختر بديلاً من فئة أخرى.',
              },
              source: 'rules:allergy',
            });
            continue;
          }
          for (const target of drug.drug_classes) {
            // Every beta-lactam here is already a penicillin or a cephalosporin with its own rule.
            if (target === 'CLS-BETA-LACTAMS') continue;
            const cross = kb.crossRules.find((r) => r.allergen_class === cls && r.target_class === target);
            if (!cross) continue;
            add({
              alert_key: `DAC:${target}:${cls}`,
              type: 'drug_allergy',
              severity: isSevere(al.severity) ? cross.severity_if_severe : cross.severity_if_mild,
              item_keys: [p.key],
              rule_id: cross.rule_id,
              title: {
                en: `Possible cross-reaction (${label.en} -> ${labelOfCode(target).en})`,
                ar: `حساسية متقاطعة محتملة (${label.ar} -> ${labelOfCode(target).ar})`,
              },
              message: { en: cross.note_en, ar: cross.note_ar },
              management: {
                en: 'Check the allergy history or switch to an unrelated class.',
                ar: 'راجع تاريخ الحساسية بدقة أو استبدل الدواء بفئة غير متقاطعة.',
              },
              source: 'rules:cross-reactivity',
            });
          }
        }
      }
    }

    for (const cond of input.conditions) {
      for (const contra of drug.contraindications) {
        if (!cond.icd10_code.toUpperCase().startsWith(contra.icd10_prefix.toUpperCase())) continue;
        add({
          alert_key: `DC:${drug.code}:${contra.icd10_prefix}`,
          type: 'drug_condition',
          severity: contra.severity,
          item_keys: [p.key],
          rule_id: `DC-${contra.icd10_prefix}`,
          title: {
            en: `Condition precaution (${cond.icd10_code})`,
            ar: `تحذير مع الحالة الصحية (${cond.icd10_code})`,
          },
          message: { en: contra.note_en, ar: contra.note_ar },
          management: {
            en: 'Review benefit/risk or select a safer alternative for this condition.',
            ar: 'راجع الملاءمة الطبية أو اختر بديلاً أكثر أماناً مع هذه الحالة.',
          },
          source: 'rules:condition',
        });
      }
    }
  }

  // An allergy written in words nobody could match is shown to the prescriber instead of ignored.
  const unreadable = allergies.filter(
    (a) => a.codes.length === 0 && a.allergen_type !== 'food' && a.allergen_type !== 'environmental',
  );
  if (unreadable.length > 0 && proposed.length > 0) {
    add({
      alert_key: 'DA:UNMATCHED',
      type: 'drug_allergy',
      severity: 'moderate',
      item_keys: proposed.map((p) => p.key),
      rule_id: 'ALG-UNMATCHED',
      title: { en: 'An allergy could not be checked automatically', ar: 'فيه حساسية ماقدرناش نفحصها تلقائياً' },
      message: {
        en: `The record has ${unreadable.length} allergy written as free text.`,
        ar: `ملف المريض فيه ${unreadable.length} حساسية مكتوبة نص حر.`,
      },
      management: {
        en: 'Read the allergy list and confirm with the patient before prescribing.',
        ar: 'اقرأ قائمة الحساسية واتأكد من المريض قبل كتابة الروشتة.',
      },
      source: 'rules:allergy',
    });
  }

  const alertList = [...alerts.values()].sort((a, b) => SEVERITY_RANK[b.severity] - SEVERITY_RANK[a.severity]);

  await recordAiTelemetry(input.db ?? null, {
    feature: 'clinical_safety_local',
    model: 'local-rules',
    provider: 'local_zero_token',
    cacheHit: false,
    inputTokens: 0,
    outputTokens: 0,
    savedTokensEstimate: 320,
    latencyMs: Math.max(1, Date.now() - t0),
    role: input.role ?? 'doctor',
  });

  return {
    checks_status: unmapped.length === 0 && unreadable.length === 0 ? 'complete' : 'partial',
    engine_version: 'rules-v3',
    dataset_version: 'smarthealth-rag-v1',
    unmapped_drug_ids: unmapped,
    alerts: alertList,
  };
}
