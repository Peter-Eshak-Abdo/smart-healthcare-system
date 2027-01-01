import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (file: string) => readFileSync(new URL(file, import.meta.url), 'utf8');

describe('what the browser may use', () => {
  it('is the same on Vercel, in the local server and on the patient site', () => {
    const policy = 'camera=(self), microphone=(self), geolocation=(self)';
    for (const file of ['../vercel.json', '../next.config.ts', '../../firebase.json']) {
      const found = [...read(file).matchAll(/camera=\([^"']*/g)].map((m) => m[0]);
      expect(found.length, file).toBeGreaterThan(0);
      expect(new Set(found), file).toEqual(new Set([policy]));
    }
  });
});
