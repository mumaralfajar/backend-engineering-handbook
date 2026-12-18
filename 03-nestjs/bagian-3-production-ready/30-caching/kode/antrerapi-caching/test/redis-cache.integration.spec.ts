import { Redis } from 'ioredis';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildTenantCacheKey } from '../src/cache-key.js';
import { RedisTtlCacheStore } from '../src/redis-cache.store.js';

const redisUrl = process.env.REDIS_URL;

describe.runIf(Boolean(redisUrl))('Modul 30 · RedisTtlCacheStore Integration (AntreRapi)', () => {
  let redis: Redis;
  let store: RedisTtlCacheStore;

  beforeAll(async () => {
    redis = new Redis(redisUrl!);
    store = new RedisTtlCacheStore(redis);
    await redis.ping();
  });

  beforeEach(async () => {
    await store.invalidateByPrefix('t:');
    store.resetStats();
  });

  afterAll(async () => {
    await store.invalidateByPrefix('t:');
    await redis.quit();
  });

  it('menyimpan cache per tenant dengan PTTL, melayani HIT, dan mengisolasi antar-tenant', async () => {
    const keyMelati = buildTenantCacheKey('salon-melati', 'availability', '2026-12-10:svc-potong');
    const keyBarber = buildTenantCacheKey('barber-jaya', 'availability', '2026-12-10:svc-potong');

    const loader = vi.fn(async (slots: string[]) => slots);

    const first = await store.getOrLoad(keyMelati, 30_000, () => loader(['10:00', '11:00']));
    expect(first.cacheStatus).toBe('MISS');
    expect(first.value).toEqual(['10:00', '11:00']);

    const second = await store.getOrLoad(keyMelati, 30_000, () => loader(['99:99']));
    expect(second.cacheStatus).toBe('HIT');
    expect(second.value).toEqual(['10:00', '11:00']);
    expect(loader).toHaveBeenCalledTimes(1);

    const pttl = await redis.pttl(keyMelati);
    expect(pttl).toBeGreaterThan(0);
    expect(pttl).toBeLessThanOrEqual(30_000);

    const other = await store.getOrLoad(keyBarber, 30_000, () => loader(['09:00']));
    expect(other.cacheStatus).toBe('MISS');
    expect(other.value).toEqual(['09:00']);
  });

  it('menginvalidasi prefix tenant memakai SCAN + UNLINK tanpa menyentuh tenant lain', async () => {
    const melati1 = buildTenantCacheKey('salon-melati', 'availability', '2026-12-10:svc-potong');
    const melati2 = buildTenantCacheKey('salon-melati', 'availability', '2026-12-10:svc-creambath');
    const barber1 = buildTenantCacheKey('barber-jaya', 'availability', '2026-12-10:svc-potong');

    await store.getOrLoad(melati1, 30_000, async () => ['10:00']);
    await store.getOrLoad(melati2, 30_000, async () => ['13:00']);
    await store.getOrLoad(barber1, 30_000, async () => ['09:00']);

    const removed = await store.invalidateByPrefix(buildTenantCacheKey('salon-melati', 'availability', '2026-12-10:'));
    expect(removed).toBe(2);

    expect(await redis.get(melati1)).toBeNull();
    expect(await redis.get(melati2)).toBeNull();
    expect(await redis.get(barber1)).not.toBeNull();
  });

  it('single-flight menggabungkan 20 pemanggilan paralel menjadi 1 loader ke Redis', async () => {
    const key = buildTenantCacheKey('salon-melati', 'availability', '2026-12-11:svc-potong');
    const loader = vi.fn(async () => {
      await new Promise((resolve) => setTimeout(resolve, 25));
      return ['14:00', '15:00'];
    });

    const results = await Promise.all(
      Array.from({ length: 20 }, () => store.getOrLoad(key, 30_000, loader)),
    );

    expect(loader).toHaveBeenCalledTimes(1);
    for (const res of results) {
      expect(res.value).toEqual(['14:00', '15:00']);
    }
  });

  it('menghormati kadaluwarsa TTL asli di Redis', async () => {
    const key = buildTenantCacheKey('salon-melati', 'availability', '2026-12-12:svc-potong');
    let seq = 0;

    const first = await store.getOrLoad(key, 150, async () => [`slot-${++seq}`]);
    expect(first.cacheStatus).toBe('MISS');
    expect(first.value).toEqual(['slot-1']);

    await new Promise((resolve) => setTimeout(resolve, 220));

    const afterExpiry = await store.getOrLoad(key, 150, async () => [`slot-${++seq}`]);
    expect(afterExpiry.cacheStatus).toBe('MISS');
    expect(afterExpiry.value).toEqual(['slot-2']);
  });
});
