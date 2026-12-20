#!/usr/bin/env node
/**
 * Scans built client bundles (web-admin/.next/static and mobile-app/build/web)
 * to ensure server-only secrets, private keys, or internal env var values never leak (SEC-26).
 */
import { readdirSync, readFileSync, statSync, existsSync } from 'node:fs';
import { join, extname } from 'node:path';
import process from 'node:process';

const SCAN_DIRS = [
  'web-admin/.next/static',
  'mobile-app/build/web',
];

const TEXT_EXTS = new Set(['.js', '.mjs', '.cjs', '.css', '.html', '.json']);

const FORBIDDEN_PATTERNS = [
  { name: 'PEM private key', re: /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/ },
  { name: 'FIREBASE_PRIVATE_KEY', re: /\bFIREBASE_PRIVATE_KEY\b/ },
  { name: 'RX_SIGNING_PRIVATE_KEY', re: /\bRX_SIGNING_PRIVATE_KEY\b/ },
  { name: 'EMERGENCY_CARD_SIGNING_PRIVATE_KEY', re: /\bEMERGENCY_CARD_SIGNING_PRIVATE_KEY\b/ },
  { name: 'BLIND_INDEX_KEY', re: /\bBLIND_INDEX_KEY\b/ },
  { name: 'BIOMETRIC_TRANSFORM_SECRET', re: /\bBIOMETRIC_TRANSFORM_SECRET\b/ },
  { name: 'KEK_K1', re: /\bKEK_K1\b/ },
  { name: 'GEMINI_API_KEY', re: /\bGEMINI_API_KEY\b/ },
  { name: 'GROQ_API_KEY', re: /\bGROQ_API_KEY\b/ },
  { name: 'NEXT_PUBLIC_FIREBASE_PRIVATE_KEY', re: /\bNEXT_PUBLIC_FIREBASE_PRIVATE_KEY\b/ },
  { name: 'NEXT_PUBLIC_GEMINI_API_KEY', re: /\bNEXT_PUBLIC_GEMINI_API_KEY\b/ },
  { name: 'NEXT_PUBLIC_GROQ_API_KEY', re: /\bNEXT_PUBLIC_GROQ_API_KEY\b/ },
];

function walk(dir, out = []) {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const st = statSync(full);
    if (st.isDirectory()) walk(full, out);
    else if (TEXT_EXTS.has(extname(full))) out.push(full);
  }
  return out;
}

export function scanClientBundles(dirs = SCAN_DIRS) {
  const findings = [];
  let scannedFiles = 0;

  for (const dir of dirs) {
    if (!existsSync(dir)) continue;
    for (const file of walk(dir)) {
      scannedFiles += 1;
      const content = readFileSync(file, 'utf8');
      for (const pat of FORBIDDEN_PATTERNS) {
        if (pat.re.test(content)) {
          findings.push({ file, rule: pat.name });
        }
      }
    }
  }

  return { scannedFiles, findings };
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, '/').split('/').pop())) {
  const { scannedFiles, findings } = scanClientBundles();
  if (findings.length > 0) {
    process.stderr.write(`Bundle secret scan FAILED (${findings.length} finding(s)):\n`);
    for (const f of findings) process.stderr.write(`  - ${f.rule} in ${f.file}\n`);
    process.exit(1);
  }
  process.stdout.write(`Bundle secret scan OK (${scannedFiles} client asset(s) scanned).\n`);
}
