import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

class SimpleBreaker {
  state: 'CLOSED' | 'OPEN' | 'HALF_OPEN' = 'CLOSED';
  private failures = 0;
  private openedAt = 0;

  async execute<T>(fn: () => Promise<T>, nowMs: number, cooldownMs = 5000): Promise<T> {
    if (this.state === 'OPEN') {
      if (nowMs - this.openedAt < cooldownMs) throw new Error('CIRCUIT_OPEN');
      this.state = 'HALF_OPEN';
    }
    try {
      const res = await fn();
      this.state = 'CLOSED';
      this.failures = 0;
      return res;
    } catch (err) {
      this.failures++;
      if (this.failures >= 2) {
        this.state = 'OPEN';
        this.openedAt = nowMs;
      }
      throw err;
    }
  }
}

describe('Latihan 4 — Flaky Vendor Breaker', () => {
  it('berpindah dari CLOSED ke OPEN lalu pulih lewat HALF_OPEN', async () => {
    const breaker = new SimpleBreaker();
    await assert.rejects(() => breaker.execute(async () => { throw new Error('503'); }, 1000));
    await assert.rejects(() => breaker.execute(async () => { throw new Error('503'); }, 1100));
    assert.equal(breaker.state, 'OPEN');

    await assert.rejects(() => breaker.execute(async () => 'ok', 2000), /CIRCUIT_OPEN/);
    const ok = await breaker.execute(async () => 'ok', 7000);
    assert.equal(ok, 'ok');
    assert.equal(breaker.state, 'CLOSED');
  });
});
