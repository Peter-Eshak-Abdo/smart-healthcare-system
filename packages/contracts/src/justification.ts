const REPEATED_CHAR_RE = /(.)\1{4,}/u;

/** A doctor's reason for ignoring a warning must say something. Kept apart from the schemas, so that a page can use it without zod. */
export function isMeaningfulJustification(text: string): boolean {
  const trimmed = text.trim();
  if (trimmed.length < 15) return false;
  if (REPEATED_CHAR_RE.test(trimmed)) return false;
  const distinctWords = new Set(
    trimmed
      .split(/\s+/)
      .map((w) => w.replace(/[^\p{L}\p{N}]/gu, '').toLowerCase())
      .filter((w) => w.length >= 2),
  );
  return distinctWords.size >= 3;
}
