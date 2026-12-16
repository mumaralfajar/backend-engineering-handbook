import assert from 'node:assert/strict';
import test from 'node:test';

export function canCancelBooking(startsAtIso: string, clock: () => Date, minHours = 2): boolean {
  const diffMs = Date.parse(startsAtIso) - clock().getTime();
  return diffMs >= minHours * 60 * 60 * 1000;
}

test('canCancelBooking mengevaluasi batas waktu berdasarkan clock palsu', () => {
  const startsAt = '2026-12-10T10:00:00.000Z';
  assert.equal(canCancelBooking(startsAt, () => new Date('2026-12-10T07:30:00.000Z')), true);
  assert.equal(canCancelBooking(startsAt, () => new Date('2026-12-10T08:30:00.000Z')), false);
});
