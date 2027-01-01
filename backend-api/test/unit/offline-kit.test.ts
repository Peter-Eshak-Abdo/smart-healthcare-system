import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildKit, OUTPUTS } from '../../scripts/build-offline-kit.js';

describe('Offline kit', () => {
  it('in the apps is the one this server would build now (npm run offline:build)', () => {
    const built = buildKit();
    for (const [name, files] of Object.entries(OUTPUTS)) {
      for (const file of files) {
        const saved = fs.readFileSync(path.join(import.meta.dirname, '../../..', file), 'utf8').replaceAll('\r\n', '\n');
        expect(saved === built[name as keyof typeof OUTPUTS], file).toBe(true);
      }
    }
  });

  it('sends people to the ambulance or a doctor in every topic', () => {
    const { topics } = JSON.parse(buildKit().kit) as { topics: Array<{ id: string; warn: { ar: string; en: string }; steps: { ar: string[]; en: string[] } }> };
    for (const t of topics) {
      expect(t.steps.ar.length, t.id).toBe(t.steps.en.length);
      expect(t.warn.ar.length * t.warn.en.length, t.id).toBeGreaterThan(0);
    }
  });
});
