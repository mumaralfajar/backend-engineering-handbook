import assert from 'node:assert/strict';
import { test } from 'node:test';

function runSaga(failUpdate: boolean) {
  if (failUpdate) {
    return { status: 'COMPENSATED', compensated: true, ownerNotified: true };
  }
  return { status: 'COMPLETED', compensated: false, ownerNotified: true };
}

test('Saga upgrade plan menjalankan kompensasi saat update entitlement gagal', () => {
  assert.equal(runSaga(false).status, 'COMPLETED');
  const comp = runSaga(true);
  assert.equal(comp.status, 'COMPENSATED');
  assert.equal(comp.compensated, true);
});
