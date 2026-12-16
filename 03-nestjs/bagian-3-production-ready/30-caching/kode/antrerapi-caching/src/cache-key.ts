export function buildTenantCacheKey(tenantId: string, resource: string, suffix: string): string {
  const cleanTenant = tenantId.trim().toLowerCase();
  if (!cleanTenant) {
    throw new Error('tenantId wajib diisi untuk membuat kunci cache multi-tenant.');
  }
  return `t:${cleanTenant}:${resource.trim()}:${suffix.trim()}`;
}
