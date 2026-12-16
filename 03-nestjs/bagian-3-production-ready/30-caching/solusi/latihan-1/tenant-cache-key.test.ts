import assert from 'node:assert/strict';
import test from 'node:test';

export function buildTenantCacheKey(tenantId: string, resource: string, suffix: string): string {
  const clean = tenantId.trim().toLowerCase();
  if (!clean) throw new Error('tenantId wajib diisi');
  return `t:${clean}:${resource.trim()}:${suffix.trim()}`;
}

test('buildTenantCacheKey selalu diawali t:{tenantId}: dan menolak tenant kosong', () => {
  assert.equal(
    buildTenantCacheKey('Salon-Melati', 'availability', '2026-12-10:svc-1'),
    't:salon-melati:availability:2026-12-10:svc-1',
  );
  assert.throws(() => buildTenantCacheKey('   ', 'availability', '2026-12-10'), /wajib diisi/);
});
