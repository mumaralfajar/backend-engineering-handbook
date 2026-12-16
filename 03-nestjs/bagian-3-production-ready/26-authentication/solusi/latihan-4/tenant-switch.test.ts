import assert from 'node:assert/strict';
import test from 'node:test';

interface Membership {
  tenantId: string;
  role: 'OWNER' | 'ADMIN' | 'STAFF';
}

export function switchTenantClaim(
  memberships: Membership[],
  targetTenantId: string,
): { tenantId: string; role: string } {
  const found = memberships.find((m) => m.tenantId === targetTenantId);
  if (!found) {
    throw new Error(`Akses ditolak ke tenant ${targetTenantId}`);
  }
  return { tenantId: found.tenantId, role: found.role };
}

test('switchTenantClaim memvalidasi keanggotaan sebelum menerbitkan klaim baru', () => {
  const list: Membership[] = [
    { tenantId: 'salon-melati', role: 'OWNER' },
    { tenantId: 'barber-jaya', role: 'STAFF' },
  ];
  assert.deepEqual(switchTenantClaim(list, 'barber-jaya'), {
    tenantId: 'barber-jaya',
    role: 'STAFF',
  });
  assert.throws(() => switchTenantClaim(list, 'tenant-asing'), /Akses ditolak/);
});
