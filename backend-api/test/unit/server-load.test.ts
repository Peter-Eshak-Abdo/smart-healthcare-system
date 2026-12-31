import { describe, expect, it } from 'vitest';
import { InMemoryRedis } from '../../src/integrations/redis.js';
import { World } from '../helpers/world.js';

describe('load on the small server', () => {
  it('sends long lists compressed, and still says that nobody may store them', async () => {
    const w = new World();
    const admin = w.user('admin');
    for (let i = 0; i < 60; i += 1) w.user('doctor');
    const packed = await w.call('get', '/admin/users?limit=50', admin, undefined, { 'Accept-Encoding': 'gzip' });
    expect(packed.status).toBe(200);
    expect(packed.body.data).toHaveLength(50);
    expect(packed.headers['content-encoding']).toBe('gzip');
    expect(packed.headers['cache-control']).toBe('no-store, private');
    const plain = await w.call('get', '/admin/users?limit=50', admin, undefined, { 'Accept-Encoding': 'identity' });
    expect(plain.headers['content-encoding']).toBeUndefined();
    expect(plain.body).toEqual(packed.body);
  });

  it('keeps no more than a fixed number of keys in memory, and drops the finished ones first', async () => {
    const redis = new InMemoryRedis();
    await redis.set('valid', '1', 'EX', 600);
    for (let i = 0; i < 20_000; i += 1) await redis.set(`old:${i}`, '1', 'EX', -1);
    await redis.set('new', '1', 'EX', 600);
    expect(await redis.get('valid')).toBe('1');
    expect(await redis.get('new')).toBe('1');
    expect((redis as unknown as { store: Map<string, unknown> }).store.size).toBeLessThan(10);
  });
});
