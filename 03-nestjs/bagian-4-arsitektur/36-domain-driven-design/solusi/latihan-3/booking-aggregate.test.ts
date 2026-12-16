import assert from 'node:assert/strict';
import { test } from 'node:test';

class BookingAgg {
  reschedules = 0;
  reschedule() {
    if (this.reschedules >= 2) throw new Error('BR-13 max 2x');
    this.reschedules++;
  }
}

test('BookingAggregate mengizinkan maksimal 2x reschedule sesuai BR-13', () => {
  const b = new BookingAgg();
  b.reschedule();
  b.reschedule();
  assert.throws(() => b.reschedule());
});
