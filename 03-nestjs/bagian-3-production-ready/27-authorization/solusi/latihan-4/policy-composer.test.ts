import assert from 'node:assert/strict';
import test from 'node:test';

type Subject = 'billing' | 'service' | 'audit';
type Role = 'OWNER' | 'ADMIN' | 'STAFF';

const POLICY_MATRIX: Record<Role, Record<Subject, boolean>> = {
  OWNER: { billing: true, service: true, audit: true },
  ADMIN: { billing: false, service: true, audit: false },
  STAFF: { billing: false, service: false, audit: false },
};

export function evaluatePolicy(role: Role, subject: Subject): boolean {
  return POLICY_MATRIX[role]?.[subject] ?? false;
}

test('evaluatePolicy mengikuti matriks hak akses AntreRapi', () => {
  assert.equal(evaluatePolicy('OWNER', 'billing'), true);
  assert.equal(evaluatePolicy('ADMIN', 'billing'), false);
  assert.equal(evaluatePolicy('ADMIN', 'service'), true);
  assert.equal(evaluatePolicy('STAFF', 'service'), false);
});
