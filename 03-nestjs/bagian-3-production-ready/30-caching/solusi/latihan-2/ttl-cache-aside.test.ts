import assert from 'node:assert/strict';
import test from 'node:test';

export class TtlCacheAside<T> {
  private readonly map = new Map<string, { value: T; expiresAtMs: number }>();

  getOrLoad(key: string, ttlMs: number, nowMs: number, loader: () => T): { value: T; hit: boolean } {
    const entry = this.map.get(key);
    if (entry && nowMs < entry.expiresAtMs) {
      return { value: entry.value, hit: true };
    }
    const value = loader();
    this.map.set(key, { value, expiresAtMs: nowMs + ttlMs });
    return { value, hit: false };
  }
}

test('TtlCacheAside mengembalikan hit sebelum TTL dan memuat ulang setelah TTL habis', () => {
  const cache = new TtlCacheAside<string[]>();
  let calls = 0;
  const load = () => {
    calls += 1;
    return ['10:00'];
  };

  assert.equal(cache.getOrLoad('t:salon:a', 5000, 1000, load).hit, false);
  assert.equal(cache.getOrLoad('t:salon:a', 5000, 4000, load).hit, true);
  assert.equal(cache.getOrLoad('t:salon:a', 5000, 6500, load).hit, false);
  assert.equal(calls, 2);
});
