import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

class TenantRateLimiter {
  private readonly counts = new Map<string, number>();

  allow(tenantSlug: string, maxPerWindow: number): boolean {
    const cur = this.counts.get(tenantSlug) ?? 0;
    if (cur >= maxPerWindow) return false;
    this.counts.set(tenantSlug, cur + 1);
    return true;
  }
}

describe('Latihan 4 — Noisy Neighbor Limiter', () => {
  it('menahan tenant yang burst tanpa memblokir tenant lain', () => {
    const limiter = new TenantRateLimiter();
    assert.equal(limiter.allow('tenant-promo', 2), true);
    assert.equal(limiter.allow('tenant-promo', 2), true);
    assert.equal(limiter.allow('tenant-promo', 2), false);
    assert.equal(limiter.allow('tenant-normal', 2), true);
  });
});
