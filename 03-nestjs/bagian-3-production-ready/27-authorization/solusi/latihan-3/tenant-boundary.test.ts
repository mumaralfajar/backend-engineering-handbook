import assert from 'node:assert/strict';
import test from 'node:test';

export function findTenantScopedRecord<T extends { id: string; tenantId: string }>(
  records: T[],
  tenantId: string,
  id: string,
): T {
  const found = records.find((r) => r.id === id && r.tenantId === tenantId);
  if (!found) {
    throw new Error('404_NOT_FOUND');
  }
  return found;
}

test('findTenantScopedRecord mengembalikan 404 untuk ID milik tenant lain', () => {
  const rows = [
    { id: 'bkg-1', tenantId: 'salon-melati' },
    { id: 'bkg-2', tenantId: 'barber-jaya' },
  ];
  assert.equal(findTenantScopedRecord(rows, 'salon-melati', 'bkg-1').id, 'bkg-1');
  assert.throws(() => findTenantScopedRecord(rows, 'salon-melati', 'bkg-2'), /404_NOT_FOUND/);
});
