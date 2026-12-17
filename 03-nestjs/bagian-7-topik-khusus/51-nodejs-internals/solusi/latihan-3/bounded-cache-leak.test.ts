import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

class BoundedLruCache {
  private readonly max: number;
  private readonly map = new Map<string, string>();

  constructor(max: number) {
    this.max = max;
  }

  set(k: string, v: string) {
    if (this.map.has(k)) this.map.delete(k);
    else if (this.map.size >= this.max) {
      const oldest = this.map.keys().next().value;
      if (oldest !== undefined) this.map.delete(oldest);
    }
    this.map.set(k, v);
  }

  keys(): string[] {
    return Array.from(this.map.keys());
  }
}

describe('Latihan 3 — Bounded Cache Leak Guard', () => {
  it('mengeluarkan entri terlama saat melewati kapasitas maksimum', () => {
    const cache = new BoundedLruCache(2);
    cache.set('a', '1');
    cache.set('b', '2');
    cache.set('c', '3');
    assert.deepEqual(cache.keys(), ['b', 'c']);
  });
});
