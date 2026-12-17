import assert from 'node:assert/strict';
import { test } from 'node:test';

function shouldAlertBurnRate(sloPct: number, observedErrorPct: number): boolean {
  const budget = 100 - sloPct;
  const burnRate = observedErrorPct / budget;
  return burnRate > 14;
}

test('Burn rate alert menyala saat error rate menghabiskan budget > 14x', () => {
  assert.equal(shouldAlertBurnRate(99.5, 0.5), false);
  assert.equal(shouldAlertBurnRate(99.5, 7.5), true);
});
