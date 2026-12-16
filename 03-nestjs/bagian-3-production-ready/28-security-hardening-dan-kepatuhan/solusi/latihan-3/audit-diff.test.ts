import assert from 'node:assert/strict';
import test from 'node:test';

export function createImmutableAuditEntry(
  tenantId: string,
  actorId: string,
  before: Record<string, unknown>,
  after: Record<string, unknown>,
) {
  return Object.freeze({
    tenantId,
    actorId,
    before: Object.freeze({ ...before }),
    after: Object.freeze({ ...after }),
  });
}

test('audit entry bersifat immutable (beku) untuk menjaga integritas append-only', () => {
  const entry = createImmutableAuditEntry('salon-melati', 'usr-1', { price: 50000 }, { price: 65000 });
  assert.equal(Object.isFrozen(entry), true);
  assert.equal(Object.isFrozen(entry.before), true);
  assert.throws(() => {
    (entry as { actorId: string }).actorId = 'hacker';
  });
});
