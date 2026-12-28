/**
 * Egyptian 14-digit National ID (الرقم القومي): `C YYMMDD GG SSSS K`.
 *   C       century of birth: 2 = 1900s, 3 = 2000s
 *   YYMMDD  date of birth
 *   GG      governorate of registration (88 = born abroad)
 *   SSSS    serial; its last digit (13th overall) is odd for male, even for female
 *   K       check digit
 *
 * The check digit algorithm is not officially published, so it is deliberately NOT verified: the
 * unofficial formulas in circulation reject some genuine cards, and in an emergency that would hide a
 * real patient. Only the documented structure is enforced.
 */

export const EGYPT_GOVERNORATES: Readonly<Record<string, { en: string; ar: string }>> = {
  '01': { en: 'Cairo', ar: 'القاهرة' },
  '02': { en: 'Alexandria', ar: 'الإسكندرية' },
  '03': { en: 'Port Said', ar: 'بورسعيد' },
  '04': { en: 'Suez', ar: 'السويس' },
  '11': { en: 'Damietta', ar: 'دمياط' },
  '12': { en: 'Dakahlia', ar: 'الدقهلية' },
  '13': { en: 'Sharqia', ar: 'الشرقية' },
  '14': { en: 'Qalyubia', ar: 'القليوبية' },
  '15': { en: 'Kafr El Sheikh', ar: 'كفر الشيخ' },
  '16': { en: 'Gharbia', ar: 'الغربية' },
  '17': { en: 'Monufia', ar: 'المنوفية' },
  '18': { en: 'Beheira', ar: 'البحيرة' },
  '19': { en: 'Ismailia', ar: 'الإسماعيلية' },
  '21': { en: 'Giza', ar: 'الجيزة' },
  '22': { en: 'Beni Suef', ar: 'بني سويف' },
  '23': { en: 'Fayoum', ar: 'الفيوم' },
  '24': { en: 'Minya', ar: 'المنيا' },
  '25': { en: 'Asyut', ar: 'أسيوط' },
  '26': { en: 'Sohag', ar: 'سوهاج' },
  '27': { en: 'Qena', ar: 'قنا' },
  '28': { en: 'Aswan', ar: 'أسوان' },
  '29': { en: 'Luxor', ar: 'الأقصر' },
  '31': { en: 'Red Sea', ar: 'البحر الأحمر' },
  '32': { en: 'New Valley', ar: 'الوادي الجديد' },
  '33': { en: 'Matrouh', ar: 'مطروح' },
  '34': { en: 'North Sinai', ar: 'شمال سيناء' },
  '35': { en: 'South Sinai', ar: 'جنوب سيناء' },
  '88': { en: 'Born abroad', ar: 'خارج الجمهورية' },
};

export type EgyptianIdError =
  | 'invalid_national_id'
  | 'invalid_national_id_century'
  | 'invalid_national_id_date'
  | 'invalid_national_id_governorate';

export type EgyptianIdResult =
  | {
      ok: true;
      /** The 14 ASCII digits. */
      value: string;
      date_of_birth: string;
      sex: 'male' | 'female';
      governorate_code: string;
    }
  | { ok: false; error: EgyptianIdError };

/** Arabic-Indic (٠-٩) and Persian (۰-۹) digits to ASCII. */
export function toAsciiDigits(input: string): string {
  return input
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
}

/** ASCII digits without the spaces, dashes and invisible direction marks people type or paste. */
export function normalizeNationalId(input: string): string {
  return toAsciiDigits(input).replace(/[\s\-\u200B-\u200F\u202A-\u202E\u2066-\u2069]/g, '');
}

export function parseEgyptianNationalId(input: string, now: Date = new Date()): EgyptianIdResult {
  const value = normalizeNationalId(input);
  if (!/^\d{14}$/.test(value)) return { ok: false, error: 'invalid_national_id' };
  const century = value[0];
  if (century !== '2' && century !== '3') {
    return { ok: false, error: 'invalid_national_id_century' };
  }

  const dob = `${century === '2' ? '19' : '20'}${value.slice(1, 3)}-${value.slice(3, 5)}-${value.slice(5, 7)}`;
  const parsed = new Date(`${dob}T00:00:00Z`);
  // The round trip rejects dates JavaScript would roll over, such as 31 February.
  if (
    Number.isNaN(parsed.getTime()) ||
    parsed.toISOString().slice(0, 10) !== dob ||
    parsed.getTime() > now.getTime()
  ) {
    return { ok: false, error: 'invalid_national_id_date' };
  }

  const governorate = value.slice(7, 9);
  if (!Object.hasOwn(EGYPT_GOVERNORATES, governorate)) {
    return { ok: false, error: 'invalid_national_id_governorate' };
  }
  return {
    ok: true,
    value,
    date_of_birth: dob,
    sex: Number(value[12]) % 2 === 1 ? 'male' : 'female',
    governorate_code: governorate,
  };
}
