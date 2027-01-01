import { describe, expect, it } from 'vitest';
import { World } from '../helpers/world.js';

const choices = {
  preset: 'senior',
  theme: 'light',
  font: 'xl',
  motion: 'reduced',
  vision: 'none',
  labels: true,
  simple: true,
  voice: { autoRead: true, rate: 0.75 },
  notify: { medicines: true, appointments: true, emergency: true, quiet: { on: false, from: '22:00', to: '07:00' } },
};

describe('Display and notification choices', () => {
  it('are kept per account', async () => {
    const w = new World();
    const [one, other] = [w.patient(), w.patient()];
    expect((await w.call('get', '/me/preferences', one)).body).toEqual({ preferences: null });
    expect((await w.call('put', '/me/preferences', one, choices)).status).toBe(200);
    expect((await w.call('get', '/me/preferences', one)).body.preferences).toEqual(choices);
    expect((await w.call('get', '/me/preferences', other)).body.preferences).toBeNull();
  });

  it('refuse unknown values', async () => {
    const w = new World();
    const one = w.patient();
    expect((await w.call('put', '/me/preferences', one, { ...choices, theme: 'pink' })).status).toBe(422);
    expect((await w.call('put', '/me/preferences', one, { ...choices, role: 'admin' })).status).toBe(422);
  });
});
