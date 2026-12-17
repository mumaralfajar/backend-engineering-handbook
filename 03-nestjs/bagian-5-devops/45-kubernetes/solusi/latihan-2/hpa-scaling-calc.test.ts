import assert from 'node:assert/strict';
import { test } from 'node:test';

function computeTargetReplicas(current: number, currentCpuPct: number, targetCpuPct: number, min: number, max: number): number {
  const desired = Math.ceil(current * (currentCpuPct / targetCpuPct));
  return Math.max(min, Math.min(max, desired));
}

test('HPA menghitung target replika dalam batas min..max', () => {
  assert.equal(computeTargetReplicas(2, 140, 70, 2, 10), 4);
  assert.equal(computeTargetReplicas(8, 150, 70, 2, 10), 10);
});
