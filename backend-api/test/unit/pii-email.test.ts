import { describe, expect, it } from 'vitest';
import { scrubPii } from '../../src/ai/pii.js';

describe('hiding email addresses', () => {
  it('hides every address and leaves medical text alone', () => {
    expect(scrubPii('ابعت على mona.ali+lab@mail.example.com وكمان (a@b.eg)')).toBe('ابعت على [EMAIL] وكمان ([EMAIL])');
    expect(scrubPii('HbA1c 7.5% - 120/80 @clinic')).toBe('HbA1c 7.5% - 120/80 @clinic');
  });

  it('stays fast on text made to slow it down', () => {
    for (const hostile of ['%'.repeat(200_000), `a@${'a.'.repeat(100_000)}`, 'a@'.repeat(100_000)]) {
      const start = performance.now();
      scrubPii(hostile);
      expect(performance.now() - start).toBeLessThan(1000);
    }
  });
});
