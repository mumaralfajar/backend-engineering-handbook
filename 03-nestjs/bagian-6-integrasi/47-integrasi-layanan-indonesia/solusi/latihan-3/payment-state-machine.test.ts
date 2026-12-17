import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

type Status = 'PENDING' | 'PAID' | 'EXPIRED' | 'PARTIALLY_REFUNDED' | 'REFUNDED';

const TRANSITIONS: Record<Status, Status[]> = {
  PENDING: ['PAID', 'EXPIRED'],
  PAID: ['PARTIALLY_REFUNDED', 'REFUNDED'],
  PARTIALLY_REFUNDED: ['REFUNDED'],
  EXPIRED: [],
  REFUNDED: [],
};

function applyStatus(current: Status, next: Status): Status {
  if (current === next) return current;
  return TRANSITIONS[current].includes(next) ? next : current;
}

describe('Latihan 3 — Payment State Machine', () => {
  it('mencegah status PAID mundur ke EXPIRED dan mengizinkan refund bertahap', () => {
    let status: Status = 'PENDING';
    status = applyStatus(status, 'PAID');
    assert.equal(status, 'PAID');

    status = applyStatus(status, 'EXPIRED');
    assert.equal(status, 'PAID');

    status = applyStatus(status, 'PARTIALLY_REFUNDED');
    assert.equal(status, 'PARTIALLY_REFUNDED');
  });
});
