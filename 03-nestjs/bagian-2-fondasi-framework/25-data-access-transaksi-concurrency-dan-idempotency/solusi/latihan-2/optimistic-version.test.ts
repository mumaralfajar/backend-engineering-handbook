import assert from 'node:assert/strict';
import test from 'node:test';

export function updateWithVersion(currentVersion: number, expectedVersion: number): number {
  if (currentVersion !== expectedVersion) {
    throw new Error('CONFLICT_VERSION');
  }
  return currentVersion + 1;
}

test('updateWithVersion menolak versi usang', () => {
  assert.equal(updateWithVersion(1, 1), 2);
  assert.throws(() => updateWithVersion(2, 1), /CONFLICT_VERSION/);
});
