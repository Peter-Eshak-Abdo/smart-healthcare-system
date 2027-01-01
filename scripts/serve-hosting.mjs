/**
 * Serves the built patient site with the exact headers, rewrites and cache rules of firebase.json, so a
 * security policy that would break the live site breaks here first.
 *
 *   node scripts/serve-hosting.mjs [port]     # after `flutter build web`; default port 5050
 *
 * The only difference: the page may also talk to this computer (local API and emulators).
 */
import { createReadStream, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(fileURLToPath(import.meta.url), '../..');
const { hosting } = JSON.parse(readFileSync(join(root, 'firebase.json'), 'utf8'));
const site = join(root, hosting.public);
const port = Number(process.argv[2] ?? 5050);
const LOCAL = 'http://localhost:* http://127.0.0.1:*';
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json',
  '.wasm': 'application/wasm', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon',
  '.ttf': 'font/ttf', '.otf': 'font/otf', '.woff2': 'font/woff2', '.webp': 'image/webp', '.webm': 'video/webm',
};

/** The part of Firebase's glob syntax that firebase.json uses: `**`, `*`, `{a,b}` and `@(a|b)`. */
function globToRegExp(glob) {
  const body = glob
    .replace(/[.+^$()|[\]\\]/g, (c) => ('()|'.includes(c) ? c : `\\${c}`))
    .replace(/@\(/g, '(')
    .replace(/\{([^}]*)\}/g, (_, list) => `(${list.split(',').join('|')})`)
    .replace(/\*\*\/?|\*/g, (m) => (m === '*' ? '[^/]*' : '.*'));
  return new RegExp(`^/?${body.replace(/^\//, '')}$`);
}

const rules = (hosting.headers ?? []).map((r) => ({ match: globToRegExp(r.source), headers: r.headers }));
const isFile = (path) => statSync(path, { throwIfNoEntry: false })?.isFile() ?? false;

createServer((req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  for (const rule of rules) {
    if (!rule.match.test(path)) continue;
    for (const { key, value } of rule.headers) {
      const local = key === 'Content-Security-Policy' ? value.replace('connect-src', `connect-src ${LOCAL}`) : value;
      res.setHeader(key, local);
    }
  }
  let file = join(site, normalize(path));
  if (!file.startsWith(site) || !isFile(file)) file = join(site, 'index.html');
  res.setHeader('Content-Type', TYPES[extname(file)] ?? 'application/octet-stream');
  createReadStream(file).pipe(res);
}).listen(port, () => console.log(`Patient site with the live headers: http://localhost:${port}`));
