import assert from 'node:assert/strict';
import test from 'node:test';

export function computeExponentialBackoffMs(baseMs: number, attempt: number, maxCapMs = 60_000): number {
  const raw = baseMs * 2 ** Math.max(0, attempt - 1);
  return Math.min(raw, maxCapMs);
}

test('computeExponentialBackoffMs menggandakan delay dan menghormati batas atas', () => {
  assert.equal(computeExponentialBackoffMs(1000, 1), 1000);
  assert.equal(computeExponentialBackoffMs(1000, 2), 2000);
  assert.equal(computeExponentialBackoffMs(1000, 3), 4000);
  assert.equal(computeExponentialBackoffMs(1000, 10, 30_000), 30_000);
});
