import type { LocalizedText } from '@smarthealth/contracts';

/**
 * Human-readable names for the drug-class / ingredient codes used by the safety-engine datasets
 * (CLS-* / ING-*). Allergies are stored by code so the engine can match them; patients, doctors
 * and paramedics must see a name, not "CLS-PENICILLINS".
 */
const NAMES: Record<string, LocalizedText> = {
  'CLS-ACEI': { en: 'ACE inhibitors', ar: 'مثبطات الإنزيم المحول (ACE)' },
  'CLS-ANALGESICS-ANTIPYRETICS': { en: 'Analgesics / antipyretics', ar: 'مسكنات وخافضات حرارة' },
  'CLS-ANTICOAGULANTS': { en: 'Anticoagulants', ar: 'مضادات التجلط' },
  'CLS-ANTIHISTAMINES': { en: 'Antihistamines', ar: 'مضادات الهيستامين' },
  'CLS-ANTIPLATELETS': { en: 'Antiplatelets', ar: 'مضادات الصفائح' },
  'CLS-BETA-BLOCKERS': { en: 'Beta blockers', ar: 'حاصرات بيتا' },
  'CLS-BETA-LACTAMS': { en: 'Beta-lactam antibiotics', ar: 'مضادات حيوية بيتا لاكتام' },
  'CLS-BETA2-AGONISTS': { en: 'Beta-2 agonists', ar: 'موسعات الشعب (بيتا 2)' },
  'CLS-BIGUANIDES': { en: 'Biguanides', ar: 'البيجوانيد' },
  'CLS-CCB': { en: 'Calcium channel blockers', ar: 'حاصرات قنوات الكالسيوم' },
  'CLS-CEPHALOSPORINS': { en: 'Cephalosporins', ar: 'السيفالوسبورينات' },
  'CLS-FLUOROQUINOLONES': { en: 'Fluoroquinolones', ar: 'الفلوروكينولونات' },
  'CLS-LOOP-DIURETICS': { en: 'Loop diuretics', ar: 'مدرات البول (العروية)' },
  'CLS-MACROLIDES': { en: 'Macrolides', ar: 'الماكروليدات' },
  'CLS-NITROIMIDAZOLES': { en: 'Nitroimidazoles', ar: 'النيتروإيميدازول' },
  'CLS-NSAIDS': { en: 'NSAIDs', ar: 'مسكنات مضادة للالتهاب (NSAIDs)' },
  'CLS-PENICILLINS': { en: 'Penicillins', ar: 'البنسلين ومشتقاته' },
  'CLS-PPIS': { en: 'Proton pump inhibitors', ar: 'مثبطات مضخة البروتون' },
  'CLS-STATINS': { en: 'Statins', ar: 'أدوية الكوليسترول (ستاتين)' },
  'CLS-THYROID': { en: 'Thyroid hormones', ar: 'هرمونات الغدة الدرقية' },
  'ING-AMLODIPINE': { en: 'Amlodipine', ar: 'أملوديبين' },
  'ING-AMOXICILLIN': { en: 'Amoxicillin', ar: 'أموكسيسيلين' },
  'ING-ASPIRIN': { en: 'Aspirin', ar: 'أسبرين' },
  'ING-ATORVASTATIN': { en: 'Atorvastatin', ar: 'أتورفاستاتين' },
  'ING-AZITHROMYCIN': { en: 'Azithromycin', ar: 'أزيثرومايسين' },
  'ING-BISOPROLOL': { en: 'Bisoprolol', ar: 'بيسوبرولول' },
  'ING-CAPTOPRIL': { en: 'Captopril', ar: 'كابتوبريل' },
  'ING-CEFUROXIME': { en: 'Cefuroxime', ar: 'سيفوروكسيم' },
  'ING-CETIRIZINE': { en: 'Cetirizine', ar: 'سيتريزين' },
  'ING-CIPROFLOXACIN': { en: 'Ciprofloxacin', ar: 'سيبروفلوكساسين' },
  'ING-CLAVULANATE': { en: 'Clavulanic acid', ar: 'حمض الكلافولانيك' },
  'ING-CLOPIDOGREL': { en: 'Clopidogrel', ar: 'كلوبيدوجريل' },
  'ING-DICLOFENAC': { en: 'Diclofenac', ar: 'ديكلوفيناك' },
  'ING-FUROSEMIDE': { en: 'Furosemide', ar: 'فوروسيمايد' },
  'ING-IBUPROFEN': { en: 'Ibuprofen', ar: 'إيبوبروفين' },
  'ING-LEVOTHYROXINE': { en: 'Levothyroxine', ar: 'ليفوثيروكسين' },
  'ING-METFORMIN': { en: 'Metformin', ar: 'ميتفورمين' },
  'ING-METRONIDAZOLE': { en: 'Metronidazole', ar: 'ميترونيدازول' },
  'ING-OMEPRAZOLE': { en: 'Omeprazole', ar: 'أوميبرازول' },
  'ING-PANTOPRAZOLE': { en: 'Pantoprazole', ar: 'بانتوبرازول' },
  'ING-PARACETAMOL': { en: 'Paracetamol', ar: 'باراسيتامول' },
  'ING-SALBUTAMOL': { en: 'Salbutamol', ar: 'سالبيوتامول' },
  'ING-WARFARIN': { en: 'Warfarin', ar: 'وارفارين' },
  // legacy seed code (before allergies used dataset codes)
  PENICILLIN: { en: 'Penicillin', ar: 'بنسلين' },
};

/** Display name for an allergen code; unknown codes are prettified (`ING-FOO-BAR` -> `Foo bar`). */
export function allergenName(code: string): LocalizedText {
  const known = NAMES[code];
  if (known) return known;
  const pretty = code.replace(/^(CLS|ING)-/, '').toLowerCase().replace(/-/g, ' ');
  const text = pretty.charAt(0).toUpperCase() + pretty.slice(1);
  return { en: text, ar: text };
}
