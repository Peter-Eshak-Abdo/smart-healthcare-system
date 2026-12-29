/* eslint-disable no-console */
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { DrugDatasetEntry } from '../../src/ai/rag/retriever.js';
import {
  CLASS_ENRICHMENT,
  EXPANDED_CROSS_REACTIVITY_RULES,
  EXPANDED_DDI_RULES,
  type ClassMeta,
} from './drug-rules-enrichment.js';
import {
  EGYPT_PHARMACY_CHAINS,
  EgyptDrugSchema,
  type EgyptDosageForm,
  type EgyptDrug,
} from './schemas.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BACKEND_ROOT = path.resolve(__dirname, '../..');
const DATASETS_DIR = path.join(BACKEND_ROOT, 'src/ai/datasets');
const LOCAL_SOURCE_DIR = path.join(__dirname, 'source');
const LOCAL_SOURCE_FILE = path.join(LOCAL_SOURCE_DIR, 'egyptian-drugs-raw.json');
const RAW_URL =
  'https://raw.githubusercontent.com/karem505/egyptian-drug-database/main/data/egyptian-drugs.json';

interface RawEgyptDrug {
  commercial_name_en?: string;
  commercial_name_ar?: string;
  scientific_name?: string;
  manufacturer?: string;
  drug_class?: string;
  route?: string;
  price_egp?: number;
}

const MAJOR_MANUFACTURERS = [
  'GLAXO',
  'GSK',
  'SMITHKLINE',
  'EIPICO',
  'EVA PHARMA',
  'AMOUN',
  'SANOFI',
  'AVENTIS',
  'NOVARTIS',
  'PHARCO',
  'HIKMA',
  'MARCYRL',
  'SEDICO',
  'PFIZER',
  'ASTRAZENECA',
  'ASTRA',
  'BAYER',
  'SERVIER',
  'BOEHRINGER',
  'ROCHE',
  'ABBOTT',
  'MERCK',
  'SANDOZ',
  'APEX',
  'MUP',
  'RAMEDA',
  'GLOBAL NAPI',
  'ANDALOUS',
  'ADWIA',
  'NILE',
  'CID',
  'MEMPHIS',
  'KAHIRA',
  'OCTOBER PHARMA',
  'BORG',
  'UTOPIA',
  'MASH',
  'ZETA',
  'MULTI',
  'SIGMA',
  'EUROPEAN EGYPTIAN',
];

const CORE_BRAND_MATCHERS: Array<{
  id: string;
  code: string;
  matchEn: string;
  matchSci?: string;
  brandNameEn: string;
  brandNameAr: string;
  genericNameEn: string;
  genericNameAr: string;
  activeIngredients: string[];
  classKey: string;
  dosageForm: EgyptDosageForm;
  strength: string;
  packSize: string;
  fallbackPriceEgp: number;
  manufacturer: string;
  atcCode: string;
  extraBrandNamesEn?: string[];
  extraBrandNamesAr?: string[];
  timingAr?: string;
  timingEn?: string;
  warningsAr?: string;
  warningsEn?: string;
}> = [
  {
    id: 'drug-amox-clav-1000',
    code: 'AMOX_CLAV_1000',
    matchEn: 'AUGMENTIN 1 GM',
    brandNameEn: 'Augmentin 1g Tab',
    brandNameAr: 'أوجمنتين 1 جم أقراص',
    genericNameEn: 'Amoxicillin / Clavulanic Acid',
    genericNameAr: 'أموكسيسيلين / حمض الكلافولانيك',
    activeIngredients: ['ING-AMOXICILLIN', 'ING-CLAVULANATE'],
    classKey: 'penicillin',
    dosageForm: 'tablet',
    strength: '875/125 mg',
    packSize: '14 Tablets',
    fallbackPriceEgp: 210,
    manufacturer: 'GSK / MUP',
    atcCode: 'J01CR02',
    extraBrandNamesEn: ['Augmentin 1g', 'Hibiotic 1g', 'Curam 1g'],
    extraBrandNamesAr: ['أوجمنتين 1 جم', 'هايبيوتك 1 جم', 'كيورام 1 جم'],
  },
  {
    id: 'drug-amoxil-500',
    code: 'AMOXIL_500',
    matchEn: 'EMOX 500',
    matchSci: 'AMOXICILLIN',
    brandNameEn: 'Amoxil 500mg Cap',
    brandNameAr: 'أموكسيل 500 مجم كبسول',
    genericNameEn: 'Amoxicillin',
    genericNameAr: 'أموكسيسيلين',
    activeIngredients: ['ING-AMOXICILLIN'],
    classKey: 'penicillin',
    dosageForm: 'capsule',
    strength: '500 mg',
    packSize: '16 Capsules',
    fallbackPriceEgp: 48,
    manufacturer: 'EIPICO / GSK',
    atcCode: 'J01CA04',
    extraBrandNamesEn: ['Amoxil 500mg', 'Emox 500mg', 'Biomox 500mg'],
    extraBrandNamesAr: ['أموكسيل 500', 'إيموكس 500', 'بيوموكس 500'],
  },
  {
    id: 'drug-paracetamol-500',
    code: 'PARACETAMOL_500',
    matchEn: 'PANADOL ADVANCE 500',
    brandNameEn: 'Panadol 500mg Tab',
    brandNameAr: 'بنادول 500 مجم أقراص',
    genericNameEn: 'Paracetamol (Acetaminophen)',
    genericNameAr: 'باراسيتامول',
    activeIngredients: ['ING-PARACETAMOL'],
    classKey: 'analgesic_antipyretic',
    dosageForm: 'tablet',
    strength: '500 mg',
    packSize: '24 Tablets',
    fallbackPriceEgp: 46,
    manufacturer: 'GSK / Haleon',
    atcCode: 'N02BE01',
    extraBrandNamesEn: ['Panadol', 'Panadol Advance', 'Abimol', 'Cetal', 'Paramol'],
    extraBrandNamesAr: ['بنادول', 'بنادول أدفانس', 'أبيمول', 'سيتال', 'بارامول'],
  },
  {
    id: 'drug-ibuprofen-400',
    code: 'IBUPROFEN_400',
    matchEn: 'BRUFEN 400',
    brandNameEn: 'Brufen 400mg Tab',
    brandNameAr: 'بروفين 400 مجم أقراص',
    genericNameEn: 'Ibuprofen',
    genericNameAr: 'إيبوبروفين',
    activeIngredients: ['ING-IBUPROFEN'],
    classKey: 'nsaid',
    dosageForm: 'tablet',
    strength: '400 mg',
    packSize: '30 Tablets',
    fallbackPriceEgp: 54,
    manufacturer: 'Abbott / Kahira',
    atcCode: 'M01AE01',
    extraBrandNamesEn: ['Brufen 400', 'Marcofen', 'Advil'],
    extraBrandNamesAr: ['بروفين 400', 'ماركوفين', 'أدفيل'],
  },
  {
    id: 'drug-diclofenac-50',
    code: 'DICLOFENAC_50',
    matchEn: 'CATAFLAM 50',
    brandNameEn: 'Cataflam 50mg Tab',
    brandNameAr: 'كتافلام 50 مجم أقراص',
    genericNameEn: 'Diclofenac Potassium',
    genericNameAr: 'ديكلوفيناك البوتاسيوم',
    activeIngredients: ['ING-DICLOFENAC'],
    classKey: 'nsaid',
    dosageForm: 'tablet',
    strength: '50 mg',
    packSize: '20 Tablets',
    fallbackPriceEgp: 76,
    manufacturer: 'Novartis',
    atcCode: 'M01AB05',
    extraBrandNamesEn: ['Cataflam 50', 'Voltaren 50', 'Declophen'],
    extraBrandNamesAr: ['كتافلام 50', 'فولتارين 50', 'ديكلوفين'],
  },
  {
    id: 'drug-warfarin-5',
    code: 'WARFARIN_5',
    matchEn: 'MAREVAN 5',
    brandNameEn: 'Marevan 5mg Tab',
    brandNameAr: 'ماريفان 5 مجم أقراص',
    genericNameEn: 'Warfarin Sodium',
    genericNameAr: 'وارفارين',
    activeIngredients: ['ING-WARFARIN'],
    classKey: 'anticoagulant',
    dosageForm: 'tablet',
    strength: '5 mg',
    packSize: '60 Tablets',
    fallbackPriceEgp: 66,
    manufacturer: 'GSK / Glaxo',
    atcCode: 'B01AA03',
    extraBrandNamesEn: ['Marevan 5mg', 'Coumadin'],
    extraBrandNamesAr: ['ماريفان 5 مجم', 'كومادين'],
  },
  {
    id: 'drug-aspirin-100',
    code: 'ASPIRIN_100',
    matchEn: 'ASPOCID 75',
    brandNameEn: 'Aspocid 75mg Tab',
    brandNameAr: 'أسبوسيد 75 مجم أقراص',
    genericNameEn: 'Acetylsalicylic Acid (Low-Dose)',
    genericNameAr: 'أسبرين بجرعة وقائية',
    activeIngredients: ['ING-ASPIRIN'],
    classKey: 'antiplatelet',
    dosageForm: 'tablet',
    strength: '75 mg',
    packSize: '30 Tablets',
    fallbackPriceEgp: 22,
    manufacturer: 'CID',
    atcCode: 'B01AC06',
    extraBrandNamesEn: ['Aspocid 75', 'Jusprin 81', 'Aspirin Protect 100'],
    extraBrandNamesAr: ['أسبوسيد 75', 'جوسبرين 81', 'أسبرين بروتكت 100'],
  },
  {
    id: 'drug-aspirin-81',
    code: 'ASPIRIN_81',
    matchEn: 'JUSPRIN 81',
    brandNameEn: 'Jusprin 81mg Tab',
    brandNameAr: 'جوسبرين 81 مجم أقراص',
    genericNameEn: 'Acetylsalicylic Acid',
    genericNameAr: 'أسبرين',
    activeIngredients: ['ING-ASPIRIN'],
    classKey: 'antiplatelet',
    dosageForm: 'tablet',
    strength: '81 mg',
    packSize: '30 Tablets',
    fallbackPriceEgp: 38,
    manufacturer: 'Julphar Egypt',
    atcCode: 'B01AC06',
    extraBrandNamesEn: ['Jusprin 81mg', 'Aspocid'],
    extraBrandNamesAr: ['جوسبرين 81', 'أسبوسيد'],
  },
  {
    id: 'drug-clopidogrel-75',
    code: 'CLOPIDOGREL_75',
    matchEn: 'PLAVIX 75',
    brandNameEn: 'Plavix 75mg Tab',
    brandNameAr: 'بلافكس 75 مجم أقراص',
    genericNameEn: 'Clopidogrel',
    genericNameAr: 'كلوبيدوجريل',
    activeIngredients: ['ING-CLOPIDOGREL'],
    classKey: 'antiplatelet',
    dosageForm: 'tablet',
    strength: '75 mg',
    packSize: '28 Tablets',
    fallbackPriceEgp: 294,
    manufacturer: 'Sanofi',
    atcCode: 'B01AC04',
    extraBrandNamesEn: ['Plavix 75', 'Plavidosa', 'Myogrel'],
    extraBrandNamesAr: ['بلافكس 75', 'بلافيدوزا', 'مايوجريل'],
  },
  {
    id: 'drug-omeprazole-20',
    code: 'OMEPRAZOLE_20',
    matchEn: 'GASEC 20',
    brandNameEn: 'Gasec 20mg Cap',
    brandNameAr: 'جاسيك 20 مجم كبسول',
    genericNameEn: 'Omeprazole',
    genericNameAr: 'أوميبرازول',
    activeIngredients: ['ING-OMEPRAZOLE'],
    classKey: 'ppi',
    dosageForm: 'capsule',
    strength: '20 mg',
    packSize: '14 Capsules',
    fallbackPriceEgp: 68,
    manufacturer: 'Mepha / Amoun',
    atcCode: 'A02BC01',
    extraBrandNamesEn: ['Gasec 20', 'Pepzol', 'Omez'],
    extraBrandNamesAr: ['جاسيك 20', 'بيبزول', 'أوميز'],
  },
  {
    id: 'drug-pantoprazole-40',
    code: 'PANTOPRAZOLE_40',
    matchEn: 'CONTROLOC 40',
    brandNameEn: 'Controloc 40mg Tab',
    brandNameAr: 'كونترولوك 40 مجم أقراص',
    genericNameEn: 'Pantoprazole',
    genericNameAr: 'بانتوبرازول',
    activeIngredients: ['ING-PANTOPRAZOLE'],
    classKey: 'ppi',
    dosageForm: 'tablet',
    strength: '40 mg',
    packSize: '14 Tablets',
    fallbackPriceEgp: 132,
    manufacturer: 'Takeda / MUP',
    atcCode: 'A02BC02',
    extraBrandNamesEn: ['Controloc 40', 'Zurcal 40', 'Pantoloc'],
    extraBrandNamesAr: ['كونترولوك 40', 'زوركال 40', 'بانتولوك'],
  },
  {
    id: 'drug-metformin-1000',
    code: 'METFORMIN_1000',
    matchEn: 'GLUCOPHAGE 1000',
    brandNameEn: 'Glucophage 1000mg Tab',
    brandNameAr: 'جلوكوفاج 1000 مجم أقراص',
    genericNameEn: 'Metformin',
    genericNameAr: 'ميتفورمين',
    activeIngredients: ['ING-METFORMIN'],
    classKey: 'biguanide',
    dosageForm: 'tablet',
    strength: '1000 mg',
    packSize: '30 Tablets',
    fallbackPriceEgp: 64,
    manufacturer: 'Merck / Minapharm',
    atcCode: 'A10BA02',
    extraBrandNamesEn: ['Glucophage 1000', 'Cidophage 1000'],
    extraBrandNamesAr: ['جلوكوفاج 1000', 'سيدوفاج 1000'],
  },
  {
    id: 'drug-atorvastatin-20',
    code: 'ATORVASTATIN_20',
    matchEn: 'LIPITOR 20',
    brandNameEn: 'Lipitor 20mg Tab',
    brandNameAr: 'ليبيتور 20 مجم أقراص',
    genericNameEn: 'Atorvastatin',
    genericNameAr: 'أتورفاستاتين',
    activeIngredients: ['ING-ATORVASTATIN'],
    classKey: 'statin',
    dosageForm: 'tablet',
    strength: '20 mg',
    packSize: '30 Tablets',
    fallbackPriceEgp: 185,
    manufacturer: 'Pfizer Egypt',
    atcCode: 'C10AA05',
    extraBrandNamesEn: ['Lipitor 20', 'Ator 20'],
    extraBrandNamesAr: ['ليبيتور 20', 'أتور 20'],
  },
  {
    id: 'drug-bisoprolol-5',
    code: 'BISOPROLOL_5',
    matchEn: 'CONCOR 5',
    brandNameEn: 'Concor 5mg Tab',
    brandNameAr: 'كونكور 5 مجم أقراص',
    genericNameEn: 'Bisoprolol',
    genericNameAr: 'بيزوبرولول',
    activeIngredients: ['ING-BISOPROLOL'],
    classKey: 'beta_blocker',
    dosageForm: 'tablet',
    strength: '5 mg',
    packSize: '30 Tablets',
    fallbackPriceEgp: 90,
    manufacturer: 'Merck / Amoun',
    atcCode: 'C07AB07',
    extraBrandNamesEn: ['Concor 5', 'Bisoheart 5'],
    extraBrandNamesAr: ['كونكور 5', 'بيزوهارت 5'],
  },
  {
    id: 'drug-azithromycin-500',
    code: 'AZITHROMYCIN_500',
    matchEn: 'ZITHROMAX 500',
    brandNameEn: 'Zithromax 500mg Tab',
    brandNameAr: 'زيثروماكس 500 مجم أقراص',
    genericNameEn: 'Azithromycin',
    genericNameAr: 'أزيثروميسين',
    activeIngredients: ['ING-AZITHROMYCIN'],
    classKey: 'macrolide',
    dosageForm: 'tablet',
    strength: '500 mg',
    packSize: '3 Tablets',
    fallbackPriceEgp: 112,
    manufacturer: 'Pfizer Egypt',
    atcCode: 'J01FA10',
    extraBrandNamesEn: ['Zithromax 500', 'Zisrocin 500', 'Xithrone'],
    extraBrandNamesAr: ['زيثروماكس 500', 'زيسروسين 500', 'زيثروكان'],
  },
  {
    id: 'drug-ciprofloxacin-500',
    code: 'CIPROFLOXACIN_500',
    matchEn: 'CIPROFAR 500',
    brandNameEn: 'Ciprofar 500mg Tab',
    brandNameAr: 'سيبروفار 500 مجم أقراص',
    genericNameEn: 'Ciprofloxacin',
    genericNameAr: 'سيبروفلوكساسين',
    activeIngredients: ['ING-CIPROFLOXACIN'],
    classKey: 'fluoroquinolone',
    dosageForm: 'tablet',
    strength: '500 mg',
    packSize: '10 Tablets',
    fallbackPriceEgp: 56,
    manufacturer: 'Pharco',
    atcCode: 'J01MA02',
    extraBrandNamesEn: ['Ciprofar 500', 'Ciprobay 500', 'Ciprocin'],
    extraBrandNamesAr: ['سيبروفار 500', 'سيبروباي 500', 'سيبروسين'],
  },
  {
    id: 'drug-metronidazole-500',
    code: 'METRONIDAZOLE_500',
    matchEn: 'FLAGYL 500',
    brandNameEn: 'Flagyl 500mg Tab',
    brandNameAr: 'فلاجيل 500 مجم أقراص',
    genericNameEn: 'Metronidazole',
    genericNameAr: 'ميترونيدازول',
    activeIngredients: ['ING-METRONIDAZOLE'],
    classKey: 'nitroimidazole',
    dosageForm: 'tablet',
    strength: '500 mg',
    packSize: '20 Tablets',
    fallbackPriceEgp: 36,
    manufacturer: 'Sanofi',
    atcCode: 'P01AB01',
    extraBrandNamesEn: ['Flagyl 500', 'Amrizole 500'],
    extraBrandNamesAr: ['فلاجيل 500', 'أمريزول 500'],
  },
  {
    id: 'drug-salbutamol-inh',
    code: 'SALBUTAMOL_INH',
    matchEn: 'VENTOLIN',
    brandNameEn: 'Ventolin Inhaler',
    brandNameAr: 'فنتولين بخاخ',
    genericNameEn: 'Salbutamol (Albuterol)',
    genericNameAr: 'سالبوتامول',
    activeIngredients: ['ING-SALBUTAMOL'],
    classKey: 'beta2_agonist',
    dosageForm: 'inhaler',
    strength: '100 mcg/dose',
    packSize: '200 Doses',
    fallbackPriceEgp: 118,
    manufacturer: 'GSK',
    atcCode: 'R03AC02',
    extraBrandNamesEn: ['Ventolin Inhaler', 'Farcolin'],
    extraBrandNamesAr: ['فنتولين بخاخ', 'فاركولين'],
  },
  {
    id: 'drug-amlodipine-5',
    code: 'AMLODIPINE_5',
    matchEn: 'NORVASC 5',
    brandNameEn: 'Norvasc 5mg Tab',
    brandNameAr: 'نورفاسك 5 مجم أقراص',
    genericNameEn: 'Amlodipine',
    genericNameAr: 'أملوديبين',
    activeIngredients: ['ING-AMLODIPINE'],
    classKey: 'ccb',
    dosageForm: 'tablet',
    strength: '5 mg',
    packSize: '30 Tablets',
    fallbackPriceEgp: 118,
    manufacturer: 'Pfizer Egypt',
    atcCode: 'C08CA01',
    extraBrandNamesEn: ['Norvasc 5', 'Alkapress 5'],
    extraBrandNamesAr: ['نورفاسك 5', 'ألكابريس 5'],
  },
  {
    id: 'drug-captopril-25',
    code: 'CAPTOPRIL_25',
    matchEn: 'CAPOTEN 25',
    brandNameEn: 'Capoten 25mg Tab',
    brandNameAr: 'كابوتين 25 مجم أقراص',
    genericNameEn: 'Captopril',
    genericNameAr: 'كابتوبريل',
    activeIngredients: ['ING-CAPTOPRIL'],
    classKey: 'ace_inhibitor',
    dosageForm: 'tablet',
    strength: '25 mg',
    packSize: '20 Tablets',
    fallbackPriceEgp: 42,
    manufacturer: 'SmithKline / GSK',
    atcCode: 'C09AA01',
    extraBrandNamesEn: ['Capoten 25', 'Captopril 25'],
    extraBrandNamesAr: ['كابوتين 25', 'كابتوبريل 25'],
  },
  {
    id: 'drug-cetirizine-10',
    code: 'CETIRIZINE_10',
    matchEn: 'ZYRTEC 10',
    brandNameEn: 'Zyrtec 10mg Tab',
    brandNameAr: 'زيرتك 10 مجم أقراص',
    genericNameEn: 'Cetirizine',
    genericNameAr: 'سيتيريزين',
    activeIngredients: ['ING-CETIRIZINE'],
    classKey: 'antihistamine',
    dosageForm: 'tablet',
    strength: '10 mg',
    packSize: '20 Tablets',
    fallbackPriceEgp: 56,
    manufacturer: 'GSK',
    atcCode: 'R06AE07',
    extraBrandNamesEn: ['Zyrtec 10', 'Cetirak'],
    extraBrandNamesAr: ['زيرتك 10', 'سيتيراك'],
  },
  {
    id: 'drug-cefuroxime-500',
    code: 'CEFUROXIME_500',
    matchEn: 'ZINNAT 500',
    brandNameEn: 'Zinnat 500mg Tab',
    brandNameAr: 'زينات 500 مجم أقراص',
    genericNameEn: 'Cefuroxime Axetil',
    genericNameAr: 'سيفوروكسيم',
    activeIngredients: ['ING-CEFUROXIME'],
    classKey: 'cephalosporin',
    dosageForm: 'tablet',
    strength: '500 mg',
    packSize: '10 Tablets',
    fallbackPriceEgp: 174,
    manufacturer: 'GSK',
    atcCode: 'J01DC02',
    extraBrandNamesEn: ['Zinnat 500', 'Zinoximor'],
    extraBrandNamesAr: ['زينات 500', 'زينوكسيمور'],
  },
  {
    id: 'drug-furosemide-40',
    code: 'FUROSEMIDE_40',
    matchEn: 'LASIX 40',
    brandNameEn: 'Lasix 40mg Tab',
    brandNameAr: 'لازكس 40 مجم أقراص',
    genericNameEn: 'Furosemide',
    genericNameAr: 'فيوروسيميد',
    activeIngredients: ['ING-FUROSEMIDE'],
    classKey: 'loop_diuretic',
    dosageForm: 'tablet',
    strength: '40 mg',
    packSize: '20 Tablets',
    fallbackPriceEgp: 36,
    manufacturer: 'Sanofi',
    atcCode: 'C03CA01',
    extraBrandNamesEn: ['Lasix 40', 'Salex'],
    extraBrandNamesAr: ['لازكس 40', 'ساليكس'],
  },
  {
    id: 'drug-levothyroxine-50',
    code: 'LEVOTHYROXINE_50',
    matchEn: 'ELTROXIN 50',
    brandNameEn: 'Eltroxin 50mcg Tab',
    brandNameAr: 'إلتروكسين 50 مكجم أقراص',
    genericNameEn: 'Levothyroxine',
    genericNameAr: 'ليفوثيروكسين',
    activeIngredients: ['ING-LEVOTHYROXINE'],
    classKey: 'thyroid',
    dosageForm: 'tablet',
    strength: '50 mcg',
    packSize: '100 Tablets',
    fallbackPriceEgp: 68,
    manufacturer: 'GSK / Aspen',
    atcCode: 'H03AA01',
    extraBrandNamesEn: ['Eltroxin 50', 'Euthyrox 50'],
    extraBrandNamesAr: ['إلتروكسين 50', 'يوثيروكس 50'],
  },
];

function classifyDrug(sci: string, rawClass: string, brand: string): string {
  const s = `${sci} ${rawClass} ${brand}`.toUpperCase();
  if (s.includes('TRAMADOL') || s.includes('ALPRAZOLAM') || s.includes('CLONAZEPAM') || s.includes('DIAZEPAM') || s.includes('BROMAZEPAM') || s.includes('LORAZEPAM') || s.includes('ZOLPIDEM') || s.includes('PREGABALIN') || s.includes('GABAPENTIN') || s.includes('BENZODIAZEPIN') || s.includes('OPIOID')) {
    return 'psychiatric_controlled';
  }
  if (s.includes('ESCITALOPRAM') || s.includes('SERTRALINE') || s.includes('FLUOXETINE') || s.includes('PAROXETINE') || s.includes('VENLAFAXINE') || s.includes('DULOXETINE') || s.includes('SSRI') || s.includes('ANTIDEPRESSANT')) {
    return 'antidepressant_ssri';
  }
  if (s.includes('PENICILLIN') || s.includes('AMOXICILLIN') || s.includes('AMPICILLIN') || s.includes('PIPERACILLIN') || s.includes('SULTAMICILLIN')) {
    return 'penicillin';
  }
  if (s.includes('CEPHALOSPORIN') || s.includes('CEFIXIME') || s.includes('CEFUROXIME') || s.includes('CEFTRIAXONE') || s.includes('CEFDINIR') || s.includes('CEFOTAXIME') || s.includes('CEPHALEXIN') || s.includes('CEFADROXIL') || s.includes('CEFPODOXIME') || s.includes('CEFEPIME')) {
    return 'cephalosporin';
  }
  if (s.includes('AZITHROMYCIN') || s.includes('CLARITHROMYCIN') || s.includes('ERYTHROMYCIN') || s.includes('MACROLIDE') || s.includes('SPIRAMYCIN')) {
    return 'macrolide';
  }
  if (s.includes('CIPROFLOXACIN') || s.includes('LEVOFLOXACIN') || s.includes('MOXIFLOXACIN') || s.includes('OFLOXACIN') || s.includes('NORFLOXACIN') || s.includes('QUINOLONE')) {
    return 'fluoroquinolone';
  }
  if (s.includes('METRONIDAZOLE') || s.includes('TINIDAZOLE') || s.includes('ORNIDAZOLE') || s.includes('SECNIDAZOLE')) {
    return 'nitroimidazole';
  }
  if (s.includes('SULFAMETHOXAZOLE') || s.includes('SULFONAMIDE') || s.includes('SULFASALAZINE')) {
    return 'sulfonamide';
  }
  if (s.includes('WARFARIN') || s.includes('RIVAROXABAN') || s.includes('APIXABAN') || s.includes('ENOXAPARIN') || s.includes('HEPARIN') || s.includes('DABIGATRAN') || s.includes('EDOXABAN') || s.includes('ANTICOAGULANT')) {
    return 'anticoagulant';
  }
  if (s.includes('CLOPIDOGREL') || s.includes('TICAGRELOR') || s.includes('ASPOCID') || s.includes('JUSPRIN') || s.includes('ANTIPLATELET') || (s.includes('ACETYLSALICYLIC') && (s.includes('75') || s.includes('81') || s.includes('100')))) {
    return 'antiplatelet';
  }
  if (s.includes('IBUPROFEN') || s.includes('DICLOFENAC') || s.includes('KETOPROFEN') || s.includes('NAPROXEN') || s.includes('MELOXICAM') || s.includes('CELECOXIB') || s.includes('ETORICOXIB') || s.includes('PIROXICAM') || s.includes('KETOROLAC') || s.includes('NSAID') || s.includes('NON-STEROIDAL')) {
    return 'nsaid';
  }
  if (s.includes('PARACETAMOL') || s.includes('ACETAMINOPHEN')) {
    return 'analgesic_antipyretic';
  }
  if (s.includes('BISOPROLOL') || s.includes('ATENOLOL') || s.includes('METOPROLOL') || s.includes('CARVEDILOL') || s.includes('PROPRANOLOL') || s.includes('NEBIVOLOL') || s.includes('BETA-BLOCK') || s.includes('BETA BLOCK')) {
    return 'beta_blocker';
  }
  if (s.includes('CAPTOPRIL') || s.includes('RAMIPRIL') || s.includes('LISINOPRIL') || s.includes('ENALAPRIL') || s.includes('PERINDOPRIL') || s.includes('ACE INHIBITOR')) {
    return 'ace_inhibitor';
  }
  if (s.includes('VALSARTAN') || s.includes('LOSARTAN') || s.includes('CANDESARTAN') || s.includes('TELMISARTAN') || s.includes('OLMESARTAN') || s.includes('IRBESARTAN')) {
    return 'arb';
  }
  if (s.includes('AMLODIPINE') || s.includes('NIFEDIPINE') || s.includes('VERAPAMIL') || s.includes('DILTIAZEM') || s.includes('CALCIUM CHANNEL')) {
    return 'ccb';
  }
  if (s.includes('FUROSEMIDE') || s.includes('TORASEMIDE') || s.includes('BUMETANIDE') || s.includes('DIURETIC')) {
    return 'loop_diuretic';
  }
  if (s.includes('ATORVASTATIN') || s.includes('ROSUVASTATIN') || s.includes('SIMVASTATIN') || s.includes('PRAVASTATIN') || s.includes('STATIN')) {
    return 'statin';
  }
  if (s.includes('METFORMIN') || s.includes('GLUCOPHAGE') || s.includes('CIDOPHAGE')) {
    return 'biguanide';
  }
  if (s.includes('GLIMEPIRIDE') || s.includes('GLICLAZIDE') || s.includes('GLIBENCLAMIDE') || s.includes('SULFONYLUREA')) {
    return 'sulfonylurea';
  }
  if (s.includes('INSULIN') || s.includes('LANTUS') || s.includes('NOVORAPID') || s.includes('HUMALOG') || s.includes('TRESIBA')) {
    return 'insulin';
  }
  if (s.includes('SITAGLIPTIN') || s.includes('VILDAGLIPTIN') || s.includes('LINAGLIPTIN') || s.includes('EMPAGLIFLOZIN') || s.includes('DAPAGLIFLOZIN') || s.includes('ANTIDIABET')) {
    return 'dpp4_sglt2';
  }
  if (s.includes('OMEPRAZOLE') || s.includes('PANTOPRAZOLE') || s.includes('ESOMEPRAZOLE') || s.includes('LANSOPRAZOLE') || s.includes('RABEPRAZOLE') || s.includes('DEXLANSOPRAZOLE') || s.includes('PROTON PUMP')) {
    return 'ppi';
  }
  if (s.includes('SALBUTAMOL') || s.includes('ALBUTEROL') || s.includes('FORMOTEROL') || s.includes('SALMETEROL') || s.includes('BUDESONIDE') || s.includes('FLUTICASONE') || s.includes('VENTOLIN')) {
    return 'beta2_agonist';
  }
  if (s.includes('CETIRIZINE') || s.includes('LORATADINE') || s.includes('FEXOFENADINE') || s.includes('DESLORATADINE') || s.includes('LEVOCETIRIZINE') || s.includes('CHLORPHENIRAMINE') || s.includes('ANTIHISTAMINE')) {
    return 'antihistamine';
  }
  if (s.includes('LEVOTHYROXINE') || s.includes('CARBIMAZOLE') || s.includes('THYROID')) {
    return 'thyroid';
  }
  if (s.includes('DEXAMETHASONE') || s.includes('PREDNISOLONE') || s.includes('METHYLPREDNISOLONE') || s.includes('HYDROCORTISONE') || s.includes('BETAMETHASONE') || s.includes('CORTICOSTEROID')) {
    return 'corticosteroid';
  }
  if (s.includes('FLUCONAZOLE') || s.includes('ITRACONAZOLE') || s.includes('CLOTRIMAZOLE') || s.includes('KETOCONAZOLE') || s.includes('TERBINAFINE') || s.includes('ACYCLOVIR') || s.includes('VALACYCLOVIR') || s.includes('ANTIFUNGAL') || s.includes('ANTIVIRAL')) {
    return 'antifungal_antiviral';
  }
  if (s.includes('OPHTH') || s.includes('EYE DROP') || s.includes('TOBRAMYCIN') || s.includes('LATANOPROST') || s.includes('TIMOLOL') || s.includes('BRIMONIDINE')) {
    return 'ophthalmology';
  }
  if (s.includes('CREAM') || s.includes('OINT') || s.includes('LOTION') || s.includes('DERMA') || s.includes('TOPICAL') || s.includes('GEL') || s.includes('SHAMPOO')) {
    return 'dermatology';
  }
  if (s.includes('COUGH') || s.includes('MUCOLYTIC') || s.includes('BRONCH') || s.includes('AMBROXOL') || s.includes('ACETYLCYSTEINE') || s.includes('MONTELUKAST') || s.includes('COLD')) {
    return 'respiratory_other';
  }
  if (s.includes('VITAMIN') || s.includes('CHOLECALCIFEROL') || s.includes('CYANOCOBALAMIN') || s.includes('FOLIC') || s.includes('IRON') || s.includes('FERROUS') || s.includes('CALCIUM') || s.includes('MAGNESIUM') || s.includes('ZINC') || s.includes('OMEGA') || s.includes('NEURO') || s.includes('MECOBALAMIN')) {
    return 'vitamin_neuro';
  }
  if (s.includes('GASTRO') || s.includes('ANTACID') || s.includes('DOMPERIDONE') || s.includes('ONDANSETRON') || s.includes('METOCLOPRAMIDE') || s.includes('NIFUROXAZIDE') || s.includes('ANTINAL') || s.includes('MEBEVERINE') || s.includes('SIMETHICONE') || s.includes('LACTULOSE') || s.includes('HYOSCINE') || s.includes('LOPERAMIDE') || s.includes('FAMOTIDINE')) {
    return 'gi_other';
  }
  if (s.includes('SYRUP') || s.includes('SUSP') || s.includes('PEDIATRIC') || s.includes('INFANT')) {
    return 'pediatric_general';
  }
  return 'general_other';
}

function detectDosageForm(en: string, route: string): EgyptDosageForm {
  const s = `${en} ${route}`.toUpperCase();
  if (s.includes('INHAL') || s.includes('DISKUS') || s.includes('TURBUHALER') || s.includes('PUFF') || s.includes('SPRAY') && s.includes('ORAL')) return 'inhaler';
  if (s.includes('SUPP') || s.includes('RECTAL')) return 'suppository';
  if (s.includes('DROP') || s.includes('EYE') || s.includes('OPHTH') || s.includes('EAR') || s.includes('OTIC')) return 'drops';
  if (s.includes('SYRUP') || s.includes('SUSP') || s.includes('SOL.') || s.includes('ORAL.LIQUID') || s.includes('ELIXIR')) return 'syrup';
  if (s.includes('VIAL') || s.includes('AMP') || s.includes('INJ') || s.includes('PARENTERAL') || s.includes('I.V') || s.includes('I.M') || s.includes('PREFILLED') || s.includes('PEN')) return 'injection';
  if (s.includes('CREAM') || s.includes('OINT') || s.includes('GEL') || s.includes('LOTION') || s.includes('TOPICAL') || s.includes('EMUL')) return 'cream';
  if (s.includes('CAP')) return 'capsule';
  return 'tablet';
}

function extractStrength(nameEn: string): string {
  const m = nameEn.match(/\b(\d+(?:\.\d+)?(?:\s*\/\s*\d+(?:\.\d+)?)?\s*(?:MG|GM|G|MCG|IU|ML|%)(?:\s*\/\s*\d*\s*ML)?)\b/i);
  if (m?.[1]) return m[1].replace(/\s+/g, ' ').trim().toLowerCase();
  return 'Standard';
}

function extractPackSize(nameEn: string, form: EgyptDosageForm): string {
  const m = nameEn.match(/\b(\d+)\s*(?:F\.C\.)?(?:TAB|CAP|VIAL|AMP|SUPP|SACH|SYR|ML|DOSE|PEN|PATCH|BLISTER)S?\b/i);
  if (m?.[1]) {
    const n = m[1];
    const unitMap: Record<EgyptDosageForm, string> = {
      tablet: 'Tablets',
      capsule: 'Capsules',
      syrup: 'ml Bottle',
      inhaler: 'Doses',
      injection: 'Vials/Ampoules',
      cream: 'g Tube',
      drops: 'ml Bottle',
      suppository: 'Suppositories',
    };
    return `${n} ${unitMap[form]}`;
  }
  return form === 'syrup' ? '120 ml Bottle' : form === 'cream' ? '30 g Tube' : form === 'drops' ? '15 ml Bottle' : '1 Pack';
}

function normalizeIngredientCode(raw: string): string {
  const clean = raw
    .replace(/\([^)]*\)/g, '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  if (!clean || clean.length < 2) return '';
  // Normalize common synonyms
  if (clean.includes('ACETAMINOPHEN') || clean === 'PARACETAMOL') return 'ING-PARACETAMOL';
  if (clean === 'ACETYLSALICYLIC-ACID' || clean === 'ASPIRIN') return 'ING-ASPIRIN';
  if (clean.includes('CLAVULAN')) return 'ING-CLAVULANATE';
  if (clean.includes('DICLOFENAC')) return 'ING-DICLOFENAC';
  if (clean.includes('WARFARIN')) return 'ING-WARFARIN';
  if (clean.includes('ISOSORBIDE')) return 'ING-ISOSORBIDE';
  if (clean.includes('FERROUS') || clean === 'IRON') return 'ING-FERROUS';
  if (clean.includes('CALCIUM')) return 'ING-CALCIUM';
  return `ING-${clean.slice(0, 32)}`;
}

function assignChains(seedStr: string, priceEgp: number, isControlled: boolean): string[] {
  if (isControlled) {
    return ['El-Ezaby', 'Seif', 'Misr Pharmacies', 'Roushdy'];
  }
  const h = createHash('sha256').update(seedStr).digest();
  const baseCount = priceEgp < 150 ? 8 : priceEgp < 500 ? 6 : 4;
  const chains: string[] = [];
  for (let i = 0; i < EGYPT_PHARMACY_CHAINS.length && chains.length < baseCount; i += 1) {
    const idx = (h[i]! + i) % EGYPT_PHARMACY_CHAINS.length;
    const c = EGYPT_PHARMACY_CHAINS[idx]!;
    if (!chains.includes(c)) chains.push(c);
  }
  if (chains.length === 0) chains.push('El-Ezaby', 'Seif');
  return chains;
}

function slugId(name: string, idx: number): string {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  const hash = createHash('sha256').update(`${name}#${idx}`).digest('hex').slice(0, 6);
  return `drug-eg-${base || 'item'}-${hash}`;
}

function titleCase(str: string): string {
  return str
    .toLowerCase()
    .split(/\s+/)
    .map((w) => (w.length > 0 ? w[0]!.toUpperCase() + w.slice(1) : ''))
    .join(' ');
}

function estimateMaxDailyMg(strength: string): number {
  const m = strength.match(/(\d+(?:\.\d+)?)\s*(mg|g|gm|mcg)/i);
  if (!m?.[1] || !m[2]) return 2000;
  const num = Number.parseFloat(m[1]);
  const unit = m[2].toLowerCase();
  if (unit === 'g' || unit === 'gm') return Math.min(12000, Math.round(num * 1000 * 3));
  if (unit === 'mcg') return Math.max(0.1, Number(((num / 1000) * 4).toFixed(3)));
  return Math.min(6000, Math.round(num * 3));
}

async function loadRawDataset(): Promise<RawEgyptDrug[]> {
  const sourceArg = process.argv.find((a) => a.startsWith('--source='))?.slice(9);
  if (sourceArg && fs.existsSync(sourceArg)) {
    console.log(`Reading raw Egyptian drug dataset from ${sourceArg}`);
    return JSON.parse(fs.readFileSync(sourceArg, 'utf8')) as RawEgyptDrug[];
  }
  if (fs.existsSync(LOCAL_SOURCE_FILE)) {
    console.log(`Reading cached raw Egyptian drug dataset from ${LOCAL_SOURCE_FILE}`);
    return JSON.parse(fs.readFileSync(LOCAL_SOURCE_FILE, 'utf8')) as RawEgyptDrug[];
  }

  console.log(`Downloading CC0-1.0 Egyptian Drug Database from ${RAW_URL} ...`);
  const res = await fetch(RAW_URL, {
    headers: { 'User-Agent': 'SmartHealth-Seeder/1.0' },
    signal: AbortSignal.timeout(45_000),
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} downloading raw Egyptian drug dataset`);
  }
  const text = await res.text();
  const parsed = JSON.parse(text) as RawEgyptDrug[];
  fs.mkdirSync(LOCAL_SOURCE_DIR, { recursive: true });
  fs.writeFileSync(LOCAL_SOURCE_FILE, text, 'utf8');
  console.log(`Cached ${parsed.length} raw EDA-registered drugs -> ${LOCAL_SOURCE_FILE}`);
  return parsed;
}

function toRagDrugEntry(
  drug: EgyptDrug,
  meta: ClassMeta,
  extraEn: string[] = [],
  extraAr: string[] = [],
): DrugDatasetEntry {
  return {
    id: drug.id,
    code: drug.code,
    brand_names_en: Array.from(new Set([drug.brandNameEn, ...extraEn])),
    brand_names_ar: Array.from(new Set([drug.brandNameAr, ...extraAr])),
    generic_name: drug.genericNameEn,
    generic_name_ar: drug.genericNameAr,
    active_ingredients: drug.activeIngredients,
    drug_classes: drug.drugClasses,
    standard_dosage_adult: drug.standardDosageEn,
    max_daily_dose_mg: estimateMaxDailyMg(drug.strength),
    timing_instructions_en: drug.timingInstructionEn,
    timing_instructions_ar: drug.timingInstructionAr,
    contraindications: meta.contraindications,
    warnings_en: `${drug.standardDosageEn}. ${drug.timingInstructionEn}`,
    warnings_ar: `${drug.standardDosageAr}. ${drug.timingInstructionAr}`,
    side_effects_en: drug.commonSideEffectsEn,
    side_effects_ar: drug.commonSideEffectsAr,
    pregnancy_category: drug.pregnancyCategory,
  };
}

async function main(): Promise<void> {
  const limitArg = process.argv.find((a) => a.startsWith('--limit='));
  const targetTotal = Math.max(500, Math.min(3500, Number(limitArg?.slice(8) ?? 1500)));

  let rawDrugs: RawEgyptDrug[] = [];
  try {
    rawDrugs = await loadRawDataset();
  } catch (err) {
    console.warn(`Warning: could not fetch remote dataset (${String(err)}). Using existing egypt-drugs-dataset.json if present.`);
    const existingPath = path.join(DATASETS_DIR, 'egypt-drugs-dataset.json');
    if (fs.existsSync(existingPath)) {
      const existing = JSON.parse(fs.readFileSync(existingPath, 'utf8')) as EgyptDrug[];
      console.log(`Keeping existing validated dataset with ${existing.length} real Egyptian drugs.`);
      return;
    }
    throw err;
  }

  const egyptDrugs: EgyptDrug[] = [];
  const ragDrugs: DrugDatasetEntry[] = [];
  const usedIds = new Set<string>();
  const usedBrands = new Set<string>();

  // 1. Add all 24 curated core SmartHealth medications (exact IDs preserved, prices enriched from live EDA dataset!)
  for (const core of CORE_BRAND_MATCHERS) {
    const matchedRaw = rawDrugs.find((r) => {
      const en = (r.commercial_name_en ?? '').toUpperCase();
      const sci = (r.scientific_name ?? '').toUpperCase();
      const okBrand = en.includes(core.matchEn);
      const okSci = !core.matchSci || sci.includes(core.matchSci);
      return okBrand && okSci && typeof r.price_egp === 'number' && r.price_egp > 0;
    });

    const meta = CLASS_ENRICHMENT[core.classKey] ?? CLASS_ENRICHMENT.general_other!;
    const priceEgp = matchedRaw?.price_egp && matchedRaw.price_egp > 0 ? Number(matchedRaw.price_egp.toFixed(2)) : core.fallbackPriceEgp;
    const manufacturer = matchedRaw?.manufacturer ? titleCase(matchedRaw.manufacturer).slice(0, 120) : core.manufacturer;

    const entry: EgyptDrug = EgyptDrugSchema.parse({
      id: core.id,
      code: core.code,
      brandNameEn: core.brandNameEn,
      brandNameAr: core.brandNameAr,
      activeIngredients: core.activeIngredients,
      genericNameEn: core.genericNameEn,
      genericNameAr: core.genericNameAr,
      drugClass: meta.drugClass,
      drugClasses: meta.drugClasses,
      allergyCrossClasses: meta.allergyCrossClasses,
      dosageForm: core.dosageForm,
      strength: core.strength,
      packSize: core.packSize,
      priceEgp,
      manufacturer,
      atcCode: core.atcCode,
      requiresPrescription: meta.requiresPrescription,
      isControlled: meta.isControlled,
      pregnancyCategory: meta.pregnancyCategory,
      standardDosageAr: meta.standardDosageAr,
      standardDosageEn: meta.standardDosageEn,
      timingInstructionAr: core.timingAr ?? meta.timingInstructionAr,
      timingInstructionEn: core.timingEn ?? meta.timingInstructionEn,
      commonSideEffectsAr: meta.commonSideEffectsAr,
      commonSideEffectsEn: meta.commonSideEffectsEn,
      contraindicatedConditions: meta.contraindicatedConditions,
      availableAtChains: assignChains(core.id, priceEgp, meta.isControlled),
      source: 'curated_core',
    });

    egyptDrugs.push(entry);
    ragDrugs.push(toRagDrugEntry(entry, meta, core.extraBrandNamesEn, core.extraBrandNamesAr));
    usedIds.add(entry.id);
    usedBrands.add(core.matchEn.toUpperCase());
    if (matchedRaw?.commercial_name_en) {
      usedBrands.add(matchedRaw.commercial_name_en.trim().toUpperCase());
    }
  }

  // 2. Bucket remaining real EDA-registered Egyptian SKUs by therapeutic class for balanced coverage
  const buckets = new Map<string, RawEgyptDrug[]>();
  for (const r of rawDrugs) {
    const en = (r.commercial_name_en ?? '').trim();
    const ar = (r.commercial_name_ar ?? '').trim();
    const sci = (r.scientific_name ?? '').trim();
    const price = r.price_egp;
    if (!en || !ar || !sci || typeof price !== 'number' || !Number.isFinite(price) || price <= 0 || price > 200_000) {
      continue;
    }
    if (usedBrands.has(en.toUpperCase())) continue;

    const classKey = classifyDrug(sci, r.drug_class ?? '', en);
    const list = buckets.get(classKey) ?? [];
    list.push(r);
    buckets.set(classKey, list);
  }

  // Sort each bucket prioritizing well-known Egyptian/multinational manufacturers and reasonable clinical SKUs
  const scoreRaw = (r: RawEgyptDrug): number => {
    const mfg = (r.manufacturer ?? '').toUpperCase();
    const en = (r.commercial_name_en ?? '').toUpperCase();
    let score = 0;
    if (MAJOR_MANUFACTURERS.some((m) => mfg.includes(m))) score += 10;
    if ((r.commercial_name_ar ?? '').match(/[\u0600-\u06FF]/)) score += 4;
    if (en.match(/\b(TAB|CAP|SYR|SUSP|INHAL|DROP|CREAM|VIAL|AMP|SUPP)/)) score += 3;
    if (typeof r.price_egp === 'number' && r.price_egp >= 10 && r.price_egp <= 2500) score += 2;
    return score;
  };

  for (const [k, list] of buckets.entries()) {
    list.sort((a, b) => scoreRaw(b) - scoreRaw(a) || (a.commercial_name_en ?? '').localeCompare(b.commercial_name_en ?? ''));
    buckets.set(k, list);
  }

  // Per-class target quotas so every therapeutic class is deeply represented (total ~targetTotal)
  const classQuotas: Array<[string, number]> = [
    ['psychiatric_controlled', 40],
    ['antidepressant_ssri', 45],
    ['penicillin', 60],
    ['cephalosporin', 60],
    ['macrolide', 40],
    ['fluoroquinolone', 50],
    ['nitroimidazole', 25],
    ['sulfonamide', 20],
    ['nsaid', 70],
    ['analgesic_antipyretic', 55],
    ['anticoagulant', 40],
    ['antiplatelet', 35],
    ['beta_blocker', 50],
    ['ace_inhibitor', 40],
    ['arb', 45],
    ['ccb', 40],
    ['loop_diuretic', 30],
    ['statin', 45],
    ['biguanide', 35],
    ['sulfonylurea', 30],
    ['insulin', 30],
    ['dpp4_sglt2', 45],
    ['ppi', 50],
    ['gi_other', 65],
    ['beta2_agonist', 40],
    ['respiratory_other', 50],
    ['antihistamine', 45],
    ['thyroid', 20],
    ['corticosteroid', 40],
    ['dermatology', 60],
    ['ophthalmology', 45],
    ['vitamin_neuro', 60],
    ['antifungal_antiviral', 45],
    ['pediatric_general', 40],
  ];

  let idxCounter = 0;
  const pushRaw = (r: RawEgyptDrug, classKey: string): boolean => {
    const en = (r.commercial_name_en ?? '').trim();
    const ar = (r.commercial_name_ar ?? '').trim();
    const sci = (r.scientific_name ?? '').trim();
    if (usedBrands.has(en.toUpperCase())) return false;

    const ingParts = sci
      .split(/[+/&,]/)
      .map(normalizeIngredientCode)
      .filter(Boolean);
    const activeIngredients = Array.from(new Set(ingParts)).slice(0, 6);
    if (activeIngredients.length === 0) return false;

    const meta = CLASS_ENRICHMENT[classKey] ?? CLASS_ENRICHMENT.general_other!;
    const dosageForm = detectDosageForm(en, r.route ?? '');
    const strength = extractStrength(en);
    const packSize = extractPackSize(en, dosageForm);
    const priceEgp = Number((r.price_egp ?? 50).toFixed(2));
    const manufacturer = (r.manufacturer ?? 'Egyptian Pharma').trim().slice(0, 120);
    const id = slugId(en, idxCounter);
    idxCounter += 1;
    if (usedIds.has(id)) return false;

    const cleanBrandEn = titleCase(en.replace(/\s+/g, ' ').slice(0, 180));
    const code = id.replace(/^drug-eg-/, 'EG_').toUpperCase().replace(/-/g, '_').slice(0, 64);

    const parsed = EgyptDrugSchema.safeParse({
      id,
      code,
      brandNameEn: cleanBrandEn,
      brandNameAr: ar.slice(0, 180),
      activeIngredients,
      genericNameEn: titleCase(sci.replace(/\+/g, ' / ').slice(0, 260)),
      genericNameAr: `${ar.slice(0, 100)} (${titleCase(sci.split('+')[0] ?? sci).slice(0, 100)})`,
      drugClass: meta.drugClass,
      drugClasses: meta.drugClasses,
      allergyCrossClasses: meta.allergyCrossClasses,
      dosageForm,
      strength,
      packSize,
      priceEgp,
      manufacturer: titleCase(manufacturer),
      atcCode: null,
      requiresPrescription: meta.requiresPrescription,
      isControlled: meta.isControlled,
      pregnancyCategory: meta.pregnancyCategory,
      standardDosageAr: meta.standardDosageAr,
      standardDosageEn: meta.standardDosageEn,
      timingInstructionAr: meta.timingInstructionAr,
      timingInstructionEn: meta.timingInstructionEn,
      commonSideEffectsAr: meta.commonSideEffectsAr,
      commonSideEffectsEn: meta.commonSideEffectsEn,
      contraindicatedConditions: meta.contraindicatedConditions,
      availableAtChains: assignChains(id, priceEgp, meta.isControlled),
      source: 'egypt_eda_cc0',
    });

    if (!parsed.success) return false;

    egyptDrugs.push(parsed.data);
    ragDrugs.push(toRagDrugEntry(parsed.data, meta));
    usedIds.add(id);
    usedBrands.add(en.toUpperCase());
    return true;
  };

  for (const [classKey, quota] of classQuotas) {
    const candidates = buckets.get(classKey) ?? [];
    let added = 0;
    for (const r of candidates) {
      if (added >= quota || egyptDrugs.length >= targetTotal) break;
      if (pushRaw(r, classKey)) added += 1;
    }
  }

  // Top up to targetTotal from remaining major-manufacturer SKUs across all classes
  if (egyptDrugs.length < targetTotal) {
    const allRemaining = Array.from(buckets.entries()).flatMap(([k, list]) => list.map((r) => ({ k, r })));
    allRemaining.sort((a, b) => scoreRaw(b.r) - scoreRaw(a.r));
    for (const item of allRemaining) {
      if (egyptDrugs.length >= targetTotal) break;
      pushRaw(item.r, item.k);
    }
  }

  // 3. Validate uniqueness invariants
  const idCheck = new Set<string>();
  for (const d of egyptDrugs) {
    if (idCheck.has(d.id)) {
      throw new Error(`Duplicate drug id detected: ${d.id}`);
    }
    idCheck.add(d.id);
  }

  // 4. Write datasets
  fs.mkdirSync(DATASETS_DIR, { recursive: true });
  const egyptOut = path.join(DATASETS_DIR, 'egypt-drugs-dataset.json');
  const ragOut = path.join(DATASETS_DIR, 'drugs-dataset.json');
  const ddiOut = path.join(DATASETS_DIR, 'drug-interactions-dataset.json');

  fs.writeFileSync(egyptOut, JSON.stringify(egyptDrugs, null, 2), 'utf8');
  fs.writeFileSync(ragOut, JSON.stringify(ragDrugs, null, 2), 'utf8');
  fs.writeFileSync(
    ddiOut,
    JSON.stringify(
      {
        ddi_rules: EXPANDED_DDI_RULES,
        cross_reactivity_rules: EXPANDED_CROSS_REACTIVITY_RULES,
      },
      null,
      2,
    ),
    'utf8',
  );

  // Print breakdown by class
  const byClass = new Map<string, number>();
  for (const d of egyptDrugs) {
    byClass.set(d.drugClass, (byClass.get(d.drugClass) ?? 0) + 1);
  }
  console.log(`\nBuilt REAL Egyptian Drug Dataset: ${egyptDrugs.length} validated SKUs`);
  console.log(`  -> ${egyptOut}`);
  console.log(`  -> ${ragOut}`);
  console.log(`  -> ${ddiOut} (${EXPANDED_DDI_RULES.length} DDI rules, ${EXPANDED_CROSS_REACTIVITY_RULES.length} cross-reactivity rules)`);
  console.log('Class distribution:');
  for (const [cls, count] of Array.from(byClass.entries()).sort((a, b) => b[1] - a[1])) {
    console.log(`  - ${cls}: ${count}`);
  }
  console.log(`Controlled drugs: ${egyptDrugs.filter((d) => d.isControlled).length}`);
  console.log(
    `Price range (EGP): min=${Math.min(...egyptDrugs.map((d) => d.priceEgp))}, max=${Math.max(...egyptDrugs.map((d) => d.priceEgp))}`,
  );
}

main().catch((err) => {
  console.error('fetch-or-build-egypt-drugs failed:', err);
  process.exit(1);
});
