import { describe, expect, it } from 'vitest';
import ar from '@/i18n/messages/ar.json';
import en from '@/i18n/messages/en.json';
import { ApiRequestError } from '@/lib/api/errors';
import { describeProblem } from '@/lib/errors/describe';

describe('a used-up daily database limit', () => {
  it('is explained in both languages instead of "internal error"', () => {
    const error = new ApiRequestError(503, { code: 'INTERNAL_ERROR', detail: 'database_quota_exceeded' });
    for (const messages of [ar, en]) {
      const text = JSON.stringify(messages);
      expect(text.split('"database_quota_exceeded":')).toHaveLength(3); // title and advice
    }
    const shown = describeProblem(error, (key) => key === 'database_quota_exceeded' || key === 'INTERNAL_ERROR');
    expect(shown.category).toBe('maintenance');
    expect(JSON.stringify(shown)).toContain('database_quota_exceeded');
  });
});

describe('a repeat that arrives while the first request is still running', () => {
  it('asks to wait and press again, in both languages', () => {
    const error = new ApiRequestError(409, { code: 'IDEMPOTENCY_KEY_CONFLICT', detail: 'in_progress' });
    for (const messages of [ar, en]) {
      const shown = describeProblem(error, (key) => key in messages.errors);
      expect(shown.titleKeys[0]).toBe('IDEMPOTENCY_KEY_CONFLICT');
      expect(shown.actions).toEqual(['retry']);
    }
  });
});
