import { Redis } from 'ioredis';
import type { CacheStats, CacheStorePort } from './cache.store.js';

/**
 * Adapter Redis terdistribusi berbasis ioredis untuk cache multi-tenant AntreRapi.
 * Menggunakan single-flight coalescing lokal dan SCAN + UNLINK agar tidak memblokir event loop Redis.
 */
export class RedisTtlCacheStore implements CacheStorePort {
  private readonly redis: Redis;
  private readonly ownsClient: boolean;
  private readonly inFlight = new Map<string, Promise<unknown>>();
  private hits = 0;
  private misses = 0;

  constructor(redisOrUrl: Redis | string) {
    if (typeof redisOrUrl === 'string') {
      this.redis = new Redis(redisOrUrl, {
        maxRetriesPerRequest: 2,
        enableReadyCheck: true,
      });
      this.ownsClient = true;
    } else {
      this.redis = redisOrUrl;
      this.ownsClient = false;
    }
  }

  async getOrLoad<T>(
    key: string,
    ttlMs: number,
    loader: () => Promise<T>,
  ): Promise<{ value: T; cacheStatus: 'HIT' | 'MISS' }> {
    const raw = await this.redis.get(key);
    if (raw !== null) {
      this.hits += 1;
      return { value: JSON.parse(raw) as T, cacheStatus: 'HIT' };
    }

    this.misses += 1;

    const pending = this.inFlight.get(key);
    if (pending) {
      const value = (await pending) as T;
      return { value, cacheStatus: 'MISS' };
    }

    const work = (async () => {
      try {
        const value = await loader();
        await this.redis.set(key, JSON.stringify(value), 'PX', ttlMs);
        return value;
      } finally {
        this.inFlight.delete(key);
      }
    })();

    this.inFlight.set(key, work);
    const value = await work;
    return { value, cacheStatus: 'MISS' };
  }

  async invalidateByPrefix(prefix: string): Promise<number> {
    let cursor = '0';
    let removed = 0;
    const pattern = `${prefix}*`;

    do {
      const [nextCursor, keys] = await this.redis.scan(cursor, 'MATCH', pattern, 'COUNT', 100);
      cursor = nextCursor;
      if (keys.length > 0) {
        removed += await this.redis.unlink(...keys);
      }
    } while (cursor !== '0');

    return removed;
  }

  getStats(): CacheStats {
    return { hits: this.hits, misses: this.misses };
  }

  resetStats(): void {
    this.hits = 0;
    this.misses = 0;
  }

  async close(): Promise<void> {
    if (this.ownsClient) {
      await this.redis.quit();
    }
  }
}
