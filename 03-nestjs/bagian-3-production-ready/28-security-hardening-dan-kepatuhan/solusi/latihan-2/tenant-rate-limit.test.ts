import assert from 'node:assert/strict';
import test from 'node:test';

export class TenantRateLimiter {
  private readonly counters = new Map<string, { count: number; resetAtMs: number }>();

  hit(tenantId: string, nowMs: number, limit = 2, windowMs = 60_000): { allowed: boolean; retryAfterSeconds: number } {
    const entry = this.counters.get(tenantId);
    if (!entry || nowMs >= entry.resetAtMs) {
      this.counters.set(tenantId, { count: 1, resetAtMs: nowMs + windowMs });
      return { allowed: true, retryAfterSeconds: 0 };
    }
    if (entry.count >= limit) {
      return { allowed: false, retryAfterSeconds: Math.ceil((entry.resetAtMs - nowMs) / 1000) };
    }
    entry.count += 1;
    return { allowed: true, retryAfterSeconds: 0 };
  }
}

test('TenantRateLimiter mengisolasi kuota antar-tenant dan menghitung Retry-After', () => {
  const limiter = new TenantRateLimiter();
  assert.equal(limiter.hit('salon-melati', 1000, 2, 10_000).allowed, true);
  assert.equal(limiter.hit('salon-melati', 2000, 2, 10_000).allowed, true);
  const blocked = limiter.hit('salon-melati', 3000, 2, 10_000);
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.retryAfterSeconds, 8);
  assert.equal(limiter.hit('barber-jaya', 3000, 2, 10_000).allowed, true);
});
