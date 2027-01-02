import type { AppRole } from '@smarthealth/contracts';

/** The name of a role in the browser tab. Used on the server and in the browser. */
const NAMES: Record<AppRole, { ar: string; en: string }> = {
  patient: { ar: 'المريض', en: 'Patient' },
  doctor: { ar: 'الطبيب', en: 'Doctor' },
  secretary: { ar: 'السكرتارية', en: 'Secretary' },
  pharmacist: { ar: 'الصيدلي', en: 'Pharmacist' },
  pharmacy_manager: { ar: 'مدير الصيدلية', en: 'Pharmacy manager' },
  pharmacy_staff: { ar: 'فريق الصيدلية', en: 'Pharmacy staff' },
  paramedic: { ar: 'الطوارئ', en: 'Emergency' },
  admin: { ar: 'الإدارة', en: 'Admin' },
};

export const roleTitle = (role: AppRole, locale: string): string =>
  locale === 'en' ? `SmartHealth · ${NAMES[role].en}` : `سمارت هيلث · ${NAMES[role].ar}`;
/** Written by scripts/build-icons.mjs, one for each role and language. */
export const roleManifest = (role: AppRole, locale: string): string => `/brand/roles/${role}${locale === 'en' ? '-en' : ''}.webmanifest`;
