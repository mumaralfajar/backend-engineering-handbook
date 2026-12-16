import assert from 'node:assert/strict';
import { test } from 'node:test';

class TimeRange {
  readonly start: Date;
  readonly end: Date;
  constructor(start: Date, end: Date) {
    if (start.getTime() >= end.getTime()) throw new Error('Invalid TimeRange');
    this.start = start;
    this.end = end;
  }
  overlaps(other: TimeRange): boolean {
    return this.start < other.end && other.start < this.end;
  }
}

test('TimeRange memvalidasi start < end dan mendeteksi overlap', () => {
  const a = new TimeRange(new Date('2026-12-20T09:00:00Z'), new Date('2026-12-20T10:00:00Z'));
  const b = new TimeRange(new Date('2026-12-20T09:45:00Z'), new Date('2026-12-20T10:30:00Z'));
  assert.equal(a.overlaps(b), true);
  assert.throws(() => new TimeRange(new Date('2026-12-20T10:00:00Z'), new Date('2026-12-20T09:00:00Z')));
});
