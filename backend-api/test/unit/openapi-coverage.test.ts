import { readdirSync, readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

const ROUTES = new URL('../../src/modules/', import.meta.url);
const SPEC = new URL('../../../packages/contracts/openapi/smarthealth.v1.yaml', import.meta.url);

/** Parameter names differ between the code and the document, so only their position is compared. */
const shape = (path: string) => path.replace(/\{[^}]+\}|:[A-Za-z]+/g, '*');

it('every route in the code is in the API document, and the reverse', () => {
  // Registered in a loop with a template string, which the pattern below cannot read.
  const inCode = new Set(['post /appointments/*/cancel', 'post /appointments/*/check-in']);
  for (const dir of readdirSync(ROUTES)) {
    for (const file of readdirSync(new URL(`${dir}/`, ROUTES)).filter((f) => f.endsWith('.ts'))) {
      const source = readFileSync(new URL(`${dir}/${file}`, ROUTES), 'utf8');
      for (const [, method, path] of source.matchAll(/router\s*\.(get|post|put|patch|delete)\(\s*'([^']+)'/g)) {
        // The till routes are mounted under their own address; a path there is at most two parts long.
        const own = file === 'pos.ts' && !path!.startsWith('/pharmacy/') ? '/api/integrations/pharmacy/v1' : '';
        inCode.add(`${method} ${shape(own + path!.replace(/^\/v1/, ''))}`);
      }
    }
  }
  const documented = new Set<string>();
  let path = '';
  for (const line of readFileSync(SPEC, 'utf8').split(/\r?\n/)) {
    path = /^ {2}(\/\S+):$/.exec(line)?.[1] ?? path;
    const method = /^ {4}(get|post|put|patch|delete):$/.exec(line)?.[1];
    if (method) documented.add(`${method} ${shape(path.replace(/^\/v1/, ''))}`);
  }
  expect(inCode.size).toBeGreaterThan(100);
  expect([...inCode].filter((r) => !documented.has(r))).toEqual([]);
  expect([...documented].filter((r) => !inCode.has(r))).toEqual([]);
});
