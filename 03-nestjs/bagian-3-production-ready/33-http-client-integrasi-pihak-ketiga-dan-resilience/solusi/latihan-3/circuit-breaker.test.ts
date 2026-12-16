import assert from 'node:assert/strict';
import test from 'node:test';

export class SimpleCircuitBreaker {
  state: 'CLOSED' | 'OPEN' | 'HALF_OPEN' = 'CLOSED';
  private failures = 0;
  private openedAt = 0;

  private readonly threshold: number;
  private readonly cooldownMs: number;

  constructor(threshold = 2, cooldownMs = 10_000) {
    this.threshold = threshold;
    this.cooldownMs = cooldownMs;
  }

  canExecute(nowMs: number): boolean {
    if (this.state === 'OPEN' && nowMs - this.openedAt >= this.cooldownMs) {
      this.state = 'HALF_OPEN';
    }
    return this.state !== 'OPEN';
  }

  onSuccess(): void {
    this.failures = 0;
    this.state = 'CLOSED';
  }

  onFailure(nowMs: number): void {
    this.failures += 1;
    if (this.state === 'HALF_OPEN' || this.failures >= this.threshold) {
      this.state = 'OPEN';
      this.openedAt = nowMs;
    }
  }
}

test('SimpleCircuitBreaker terbuka saat threshold tercapai dan pulih via HALF_OPEN', () => {
  const cb = new SimpleCircuitBreaker(2, 5000);
  cb.onFailure(1000);
  cb.onFailure(2000);
  assert.equal(cb.state, 'OPEN');
  assert.equal(cb.canExecute(4000), false);
  assert.equal(cb.canExecute(7000), true);
  assert.equal(cb.state, 'HALF_OPEN');
  cb.onSuccess();
  assert.equal(cb.state, 'CLOSED');
});
