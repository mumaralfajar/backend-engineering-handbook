import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

function isWithinColdStartBudget(bootMs: number, maxBudgetMs = 5000): boolean {
  return bootMs >= 0 && bootMs <= maxBudgetMs;
}

describe('Latihan 2 — Cold Start Budget', () => {
  it('menerima boot <= 5000 ms dan menandai pelanggaran jika melebihi batas', () => {
    assert.equal(isWithinColdStartBudget(1450), true);
    assert.equal(isWithinColdStartBudget(6200), false);
  });
});
