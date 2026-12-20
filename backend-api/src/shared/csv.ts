/**
 * RFC 4180 CSV encoder with formula-injection neutralization (SEC-20).
 * Neutralizes spreadsheet formulas starting with =, +, -, @, tab, or carriage return
 * by prefixing a single quote before RFC 4180 quoting.
 */
const FORMULA_PREFIX_RE = /^[=+\-@\t\r]/;

export function escapeCsvCell(value: unknown): string {
  const raw = value === null || value === undefined ? '' : String(value);
  const safe = FORMULA_PREFIX_RE.test(raw) ? `'${raw}` : raw;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function toCsvRow(cells: readonly unknown[]): string {
  return cells.map(escapeCsvCell).join(',');
}
