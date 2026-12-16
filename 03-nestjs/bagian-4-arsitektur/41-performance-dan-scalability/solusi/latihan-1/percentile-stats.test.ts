import assert from 'node:assert/strict';
import { test } from 'node:test';

function percentile(samples: number[], p: number): number {
  const sorted = [...samples].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1)];
}

test('menghitung p50, p95, dan p99 dengan tepat', () => {
  const data = [12, 15, 18, 22, 25, 30, 35, 40, 90, 250];
  assert.equal(percentile(data, 50), 25);
  assert.equal(percentile(data, 95), 250);
  assert.equal(percentile(data, 99), 250);
});
