import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

function isPoolBudgetSafe(maxInstances: number, poolPerInstance: number, dbMaxConn: number): boolean {
  return maxInstances * poolPerInstance <= dbMaxConn;
}

describe('Latihan 4 — Serverless Pool Guard', () => {
  it('mencegah kehabisan koneksi database saat skala instance memuncak', () => {
    assert.equal(isPoolBudgetSafe(25, 2, 100), true);
    assert.equal(isPoolBudgetSafe(100, 5, 100), false);
  });
});
