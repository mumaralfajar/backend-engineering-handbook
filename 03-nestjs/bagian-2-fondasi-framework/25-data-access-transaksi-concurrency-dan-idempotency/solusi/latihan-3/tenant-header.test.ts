import assert from 'node:assert/strict';
import test from 'node:test';

export function resolveTenantHeader(headers: Record<string, string | undefined>): string {
  const tenant = headers['x-tenant-slug']?.trim() || headers['x-tenant']?.trim();
  if (!tenant) throw new Error('MISSING_TENANT_HEADER');
  return tenant;
}

test('resolveTenantHeader memprioritaskan X-Tenant-Slug dan fallback ke X-Tenant', () => {
  assert.equal(resolveTenantHeader({ 'x-tenant-slug': 'salon-a', 'x-tenant': 'salon-b' }), 'salon-a');
  assert.equal(resolveTenantHeader({ 'x-tenant': 'barber-b' }), 'barber-b');
});
