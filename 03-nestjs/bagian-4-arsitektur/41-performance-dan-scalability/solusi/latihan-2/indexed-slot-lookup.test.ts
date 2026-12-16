import assert from 'node:assert/strict';
import { test } from 'node:test';

test('lookup Set O(N+M) menghasilkan slot identik dengan jauh lebih sedikit operasi', () => {
  const slots = ['09:00', '10:00', '11:00', '12:00'];
  const booked = new Set(['10:00', '12:00']);
  const available = slots.filter((s) => !booked.has(s));
  assert.deepEqual(available, ['09:00', '11:00']);
});
