import assert from 'node:assert/strict';
import test from 'node:test';

export function buildAdvisoryLockKey(tenantSlug: string, staffId: string, slotIso: string): string {
  return `${tenantSlug.trim().toLowerCase()}:${staffId.trim()}:${slotIso.trim()}`;
}

test('buildAdvisoryLockKey menghasilkan kunci deterministik', () => {
  assert.equal(
    buildAdvisoryLockKey('Salon-Melati', 'STF-01', '2026-09-01T10:00:00Z'),
    'salon-melati:STF-01:2026-09-01T10:00:00Z'
  );
});
