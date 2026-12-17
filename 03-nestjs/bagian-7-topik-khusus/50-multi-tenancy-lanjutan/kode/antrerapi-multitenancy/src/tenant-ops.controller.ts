import { Controller, Get, Headers } from '@nestjs/common';
import { TenantContextService } from './tenant-context.service.js';

@Controller('tenants')
export class TenantOpsController {
  constructor(private readonly tenantContext: TenantContextService) {}

  @Get('rls-check')
  async rlsCheck(
    @Headers('x-tenant-slug') headerSlug?: string,
    @Headers('host') host?: string,
    @Headers('x-jwt-tenant') jwtTenantSlug?: string,
  ) {
    const slug = this.tenantContext.resolveTenant({ headerSlug, host, jwtTenantSlug });
    this.tenantContext.consumeTenantQuota(slug, 10);

    return this.tenantContext.runInContext(
      { tenantId: `id:${slug}`, tenantSlug: slug },
      async () => {
        const tx = this.tenantContext.runWithRlsTransaction(
          { dbRoleHasBypassRls: false, forceRowLevelSecurity: true, isLocal: true },
          (tenantId) => ({ scopedTenantId: tenantId }),
        );
        return tx;
      },
    );
  }
}
