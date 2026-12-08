import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { formatBookingLabel } from '../src/ringkas-booking.ts';

describe('Latihan 2 · tsconfig extends', () => {
  it('memformat label booking dalam minor unit sen', () => {
    assert.equal(formatBookingLabel('SMR-77', 120_000_00), 'BOOKING_OK | SMR-77=12000000');
  });
});
