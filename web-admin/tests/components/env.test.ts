import { describe, expect, it } from 'vitest';
import { cleanEnv } from '@/lib/env';

describe('cleanEnv (pasted Firebase config debris)', () => {
  it.each([
    ['AIzaSyExample,', 'AIzaSyExample'],
    ['"AIzaSyExample",', 'AIzaSyExample'],
    ["'proj.firebaseapp.com'", 'proj.firebaseapp.com'],
    ['  1:123:web:abc ;', '1:123:web:abc'],
    ['plain', 'plain'],
    ['', ''],
  ])('%j -> %j', (raw, expected) => {
    expect(cleanEnv(raw)).toBe(expected);
  });

  it('handles undefined', () => {
    expect(cleanEnv(undefined)).toBe('');
  });
});
