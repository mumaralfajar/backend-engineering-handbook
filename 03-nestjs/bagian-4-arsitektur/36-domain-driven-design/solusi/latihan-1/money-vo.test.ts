import assert from 'node:assert/strict';
import { test } from 'node:test';

class Money {
  readonly amountIdr: bigint;
  constructor(amountIdr: bigint) {
    if (amountIdr < 0n) throw new Error('Nominal negatif');
    this.amountIdr = amountIdr;
  }
  add(other: Money): Money {
    return new Money(this.amountIdr + other.amountIdr);
  }
}

test('Money Value Object immutable berbasis bigint menolak nilai negatif', () => {
  const total = new Money(50000n).add(new Money(25000n));
  assert.equal(total.amountIdr, 75000n);
  assert.throws(() => new Money(-100n));
});
