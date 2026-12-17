import assert from 'node:assert/strict';
import { test } from 'node:test';

function passesCoverageGate(bookingPct: number, billingPct: number): boolean {
  return bookingPct >= 70 && billingPct >= 70;
}

test('Coverage gate mewajibkan >= 70% untuk modul Booking dan Billing', () => {
  assert.equal(passesCoverageGate(72, 70), true);
  assert.equal(passesCoverageGate(68, 85), false);
});
