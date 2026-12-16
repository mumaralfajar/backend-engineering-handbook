import assert from 'node:assert/strict';
import { test } from 'node:test';

const applied = new Set<string>();
const revenueByTenant = new Map<string, number>();

function projectRevenue(eventId: string, tenantId: string, amount: number) {
  if (applied.has(eventId)) return;
  applied.add(eventId);
  revenueByTenant.set(tenantId, (revenueByTenant.get(tenantId) ?? 0) + amount);
}

test('projection dashboard bersifat idempoten terhadap eventId duplikat', () => {
  projectRevenue('ev-1', 'ten-a', 50000);
  projectRevenue('ev-1', 'ten-a', 50000);
  assert.equal(revenueByTenant.get('ten-a'), 50000);
});
