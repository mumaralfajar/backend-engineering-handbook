import { Inject, Injectable } from '@nestjs/common';

export const CACHE_CLOCK = Symbol('CACHE_CLOCK');

interface CacheEntry<T> {
  value: T;
  expiresAtMs: number;
}

export interface CacheStats {
  hits: number;
  misses: number;
}

export interface CacheStorePort {
  getOrLoad<T>(
    key: string,
    ttlMs: number,
    loader: () => Promise<T>,
  ): Promise<{ value: T; cacheStatus: 'HIT' | 'MISS' }>;
  invalidateByPrefix(prefix: string): Promise<number> | number;
  getStats(): CacheStats;
}

/**
 * Offline in-memory mock untuk unit/E2E test tanpa server Redis eksternal.
 * Untuk adapter terdistribusi di production, gunakan RedisTtlCacheStore (ioredis).
 */
@Injectable()
export class InMemoryTtlCacheStore implements CacheStorePort {
  private readonly store = new Map<string, CacheEntry<unknown>>();
  private readonly inFlight = new Map<string, Promise<unknown>>();
  private hits = 0;
  private misses = 0;

  constructor(@Inject(CACHE_CLOCK) private readonly clock: () => Date) {}

  async getOrLoad<T>(
    key: string,
    ttlMs: number,
    loader: () => Promise<T>,
  ): Promise<{ value: T; cacheStatus: 'HIT' | 'MISS' }> {
    const now = this.clock().getTime();
    const existing = this.store.get(key);
    if (existing && now < existing.expiresAtMs) {
      this.hits += 1;
      return { value: existing.value as T, cacheStatus: 'HIT' };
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
        this.store.set(key, {
          value,
          expiresAtMs: this.clock().getTime() + ttlMs,
        });
        return value;
      } finally {
        this.inFlight.delete(key);
      }
    })();

    this.inFlight.set(key, work);
    const value = await work;
    return { value, cacheStatus: 'MISS' };
  }

  invalidateByPrefix(prefix: string): number {
    let removed = 0;
    for (const key of this.store.keys()) {
      if (key.startsWith(prefix)) {
        this.store.delete(key);
        removed += 1;
      }
    }
    return removed;
  }

  getStats(): CacheStats {
    return { hits: this.hits, misses: this.misses };
  }

  resetStatsAndData(): void {
    this.store.clear();
    this.inFlight.clear();
    this.hits = 0;
    this.misses = 0;
  }
}
