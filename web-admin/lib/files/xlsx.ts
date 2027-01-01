/** Reads the first sheet of an .xlsx file as CSV, in the browser and without a library: the file is a zip of XML. */

const TOO_BIG = 20_000_000;

async function inflate(data: Uint8Array): Promise<string> {
  const reader = new Blob([data as BlobPart]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
  const parts: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    // A tiny file can unpack to gigabytes, so stop early.
    if ((size += value.length) > TOO_BIG) throw new Error('xlsx_too_big');
    parts.push(value);
  }
  return new Blob(parts as BlobPart[]).text();
}

async function unzip(file: ArrayBuffer): Promise<Map<string, () => Promise<string>>> {
  const view = new DataView(file);
  const bytes = new Uint8Array(file);
  let end = file.byteLength - 22;
  while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end -= 1;
  if (end < 0) throw new Error('xlsx_invalid');
  const files = new Map<string, () => Promise<string>>();
  let at = view.getUint32(end + 16, true);
  for (let n = view.getUint16(end + 10, true); n > 0 && view.getUint32(at, true) === 0x02014b50; n -= 1) {
    const method = view.getUint16(at + 10, true);
    const size = view.getUint32(at + 20, true);
    const nameLength = view.getUint16(at + 28, true);
    const local = view.getUint32(at + 42, true);
    const name = new TextDecoder().decode(bytes.subarray(at + 46, at + 46 + nameLength));
    files.set(name, async () => {
      const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
      const data = bytes.subarray(start, start + size);
      return method === 0 ? new TextDecoder().decode(data) : inflate(data);
    });
    at += 46 + nameLength + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
  }
  return files;
}

const column = (ref: string): number => [...ref.replace(/\d+$/, '')].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;
const quote = (v: string): string => (/[",\n]/.test(v) ? `"${v.replaceAll('"', '""')}"` : v);
/** Excel keeps a date as the number of days since 30 December 1899. */
const asDate = (v: string): string => (/^\d{5}(\.\d+)?$/.test(v) ? new Date(Date.UTC(1899, 11, 30) + Math.floor(Number(v)) * 86_400_000).toISOString().slice(0, 10) : v);

export async function xlsxToCsv(file: ArrayBuffer): Promise<string> {
  const files = await unzip(file);
  const sheet = files.get('xl/worksheets/sheet1.xml') ?? [...files].find(([n]) => n.startsWith('xl/worksheets/'))?.[1];
  if (!sheet) throw new Error('xlsx_invalid');
  const parse = (xml: string) => new DOMParser().parseFromString(xml, 'application/xml');
  const text = (el: Element) => [...el.getElementsByTagName('t')].map((t) => t.textContent ?? '').join('');
  const shared = files.has('xl/sharedStrings.xml') ? [...parse(await files.get('xl/sharedStrings.xml')!()).getElementsByTagName('si')].map(text) : [];
  const rows = [...parse(await sheet()).getElementsByTagName('row')].map((row) => {
    const cells: string[] = [];
    for (const c of row.getElementsByTagName('c')) {
      const raw = c.getElementsByTagName('v')[0]?.textContent ?? '';
      const type = c.getAttribute('t');
      const at = c.getAttribute('r');
      cells[at ? column(at) : cells.length] = type === 's' ? (shared[Number(raw)] ?? '') : type === 'inlineStr' ? text(c) : raw;
    }
    return Array.from(cells, (v) => (v ?? '').trim());
  });
  const date = (rows[0] ?? []).findIndex((h) => h.toLowerCase() === 'expires');
  return rows.map((r, i) => r.map((v, j) => quote(i > 0 && j === date ? asDate(v) : v)).join(',')).join('\n');
}
