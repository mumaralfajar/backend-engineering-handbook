import assert from 'node:assert/strict';
import test from 'node:test';

type Role = 'OWNER' | 'ADMIN' | 'STAFF';

export function hasRequiredRole(userRole: string, allowedRoles: Role[]): boolean {
  if (allowedRoles.length === 0) return false;
  return (allowedRoles as string[]).includes(userRole);
}

test('hasRequiredRole menolak role tidak dikenal atau di luar daftar (fail closed)', () => {
  assert.equal(hasRequiredRole('OWNER', ['OWNER']), true);
  assert.equal(hasRequiredRole('ADMIN', ['OWNER']), false);
  assert.equal(hasRequiredRole('GUEST', ['OWNER', 'ADMIN', 'STAFF']), false);
  assert.equal(hasRequiredRole('OWNER', []), false);
});
