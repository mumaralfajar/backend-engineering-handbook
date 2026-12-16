import assert from 'node:assert/strict';
import test from 'node:test';

export function assertCrossTenantIsolated(
  fetchStatus: (tenant: string, id: string) => number,
  targetTenant: string,
  foreignIds: string[],
): void {
  for (const id of foreignIds) {
    const status = fetchStatus(targetTenant, id);
    assert.equal(status, 404, `ID ${id} milik tenant lain harus mengembalikan 404`);
  }
}

test('assertCrossTenantIsolated memverifikasi seluruh ID asing menghasilkan 404', () => {
  const db = new Map([['bkg-a', 'salon-melati'], ['bkg-b', 'salon-melati']]);
  const fetchStatus = (tenant: string, id: string) => (db.get(id) === tenant ? 200 : 404);
  assert.doesNotThrow(() => assertCrossTenantIsolated(fetchStatus, 'barber-jaya', ['bkg-a', 'bkg-b']));
});
