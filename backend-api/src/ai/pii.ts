/**
 * Removes personal identifiers before any text leaves the backend for an external LLM.
 *
 * Works on what people really type: Arabic digits, phone numbers with spaces or dashes, and names
 * written with or without hamza. Medical numbers (blood pressure, sugar readings) must survive.
 */
const SEP = '[\\s.\\-]?';
const PHONE_RE = new RegExp(`(?<!\\d)(?:(?:\\+|00)?20${SEP}|0)?1[0125](?:${SEP}\\d){8}(?!\\d)`, 'g');
const LANDLINE_RE = /(?<!\d)0(?:2|3|[4-9]\d)[\s-]?\d{7,8}(?!\d)/g;
const ID_LIKE_RE = new RegExp(`(?<!\\d)[23](?:${SEP}\\d){13}(?!\\d)`, 'g');
// Takes the whole word and checks it in code: one pattern for the full address is slow on hostile input.
const EMAIL_WORD_RE = /[A-Za-z0-9._%+@-]+/g;
const IBAN_RE = /\b[A-Z]{2}\d{2}[A-Z0-9]{11,30}\b/g;
const MRN_RE = /\b(?:SH-[0-9A-Z]{8}|RX-\d{4}-\d{4,})\b/gi;
const LONG_DIGITS_RE = /(?<!\d)\d{9,}(?!\d)/g;

const ARABIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';
const PERSIAN_DIGITS = '۰۱۲۳۴۵۶۷۸۹';

function toLatinDigits(input: string): string {
  return input
    .replace(/[٠-٩]/g, (d) => String(ARABIC_DIGITS.indexOf(d)))
    .replace(/[۰-۹]/g, (d) => String(PERSIAN_DIGITS.indexOf(d)));
}

function hideEmail(word: string): string {
  const at = word.indexOf('@');
  return at > 0 && word.includes('.', at + 2) ? '[EMAIL]' : word;
}

/** Century + YYMMDD: tells a spaced-out National ID apart from a list of sugar readings. */
function looksLikeNationalId(text: string): boolean {
  const d = text.replace(/\D/g, '');
  const month = Number(d.slice(3, 5));
  const day = Number(d.slice(5, 7));
  return month >= 1 && month <= 12 && day >= 1 && day <= 31;
}

const NAME_LETTERS: Record<string, string> = { ا: '[اأإآ]', أ: '[اأإآ]', إ: '[اأإآ]', آ: '[اأإآ]', ه: '[هة]', ة: '[هة]', ي: '[يى]', ى: '[يى]' };

function namePattern(name: string): RegExp {
  const body = [...name]
    .map((ch) => NAME_LETTERS[ch] ?? (/\s/.test(ch) ? '\\s+' : ch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))
    .join('');
  return new RegExp(`(?<!\\p{L})${body}(?!\\p{L})`, 'giu');
}

export function scrubPii(input: string, knownNames: readonly string[] = []): string {
  let out = toLatinDigits(input)
    .replace(EMAIL_WORD_RE, hideEmail)
    .replace(MRN_RE, '[RECORD_ID]')
    .replace(ID_LIKE_RE, (m) => (looksLikeNationalId(m) ? '[NATIONAL_ID]' : m))
    .replace(PHONE_RE, '[PHONE]')
    .replace(LANDLINE_RE, '[PHONE]')
    .replace(IBAN_RE, '[IBAN]')
    .replace(LONG_DIGITS_RE, '[ID_NUMBER]');

  for (const full of knownNames) {
    const name = full.trim().replace(/\s+/g, ' ');
    if (name.length < 2) continue;
    // The full name first, then each part: people sign with a first or family name alone.
    const parts = name.split(' ').filter((p) => p.length >= 3);
    for (const target of new Set([name, ...parts])) out = out.replace(namePattern(target), '[PATIENT]');
  }
  return out;
}
