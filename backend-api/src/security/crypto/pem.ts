/**
 * Hosting pages change a pasted key: the quotes of the `.env` file stay, `\n` stays two characters, or line
 * ends become spaces. OpenSSL refuses all of these, so the key is put back into its standard form.
 */
export function normalizePemKey(raw: string): string {
  const text = raw
    .replace(/\\+r/g, '')
    .replace(/\\+n/g, '\n')
    .trim()
    .replace(/^["']|["']$/g, '');
  const m = /-----BEGIN ([A-Z0-9 ]+)-----([\s\S]*?)-----END \1-----/.exec(text);
  if (!m) return text;
  const body = m[2]!.replace(/\s+/g, '').replace(/(.{64})(?=.)/g, '$1\n');
  return `-----BEGIN ${m[1]}-----\n${body}\n-----END ${m[1]}-----\n`;
}
