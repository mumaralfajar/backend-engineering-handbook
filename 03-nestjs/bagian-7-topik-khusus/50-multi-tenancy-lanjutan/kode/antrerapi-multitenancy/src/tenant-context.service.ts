import { AsyncLocalStorage } from 'node:async_hooks';
import {
  BadRequestException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
} from '@nestjs/common';

export interface TenantClsStore {
  tenantId: string;
  tenantSlug: string;
}

@Injectable()
export class TenantContextService {
  private readonly als = new AsyncLocalStorage<TenantClsStore>();
  private readonly tenantBuckets = new Map<string, number>();

  resolveTenant(input: { headerSlug?: string; host?: string; jwtTenantSlug?: string }): string {
    const fromHost = input.host?.endsWith('.antrerapi.test')
      ? input.host.replace('.antrerapi.test', '')
      : undefined;
    const resolved = input.headerSlug ?? fromHost;
    if (!resolved) {
      throw new BadRequestException('Tenant tidak dapat diresolusi dari header atau subdomain');
    }
    if (input.jwtTenantSlug && input.jwtTenantSlug !== resolved) {
      throw new ForbiddenException('Tenant pada JWT tidak cocok dengan header/subdomain');
    }
    return resolved;
  }

  runInContext<T>(store: TenantClsStore, fn: () => Promise<T>): Promise<T> {
    return this.als.run(store, fn);
  }

  getCurrentTenant(): TenantClsStore | undefined {
    return this.als.getStore();
  }

  runWithRlsTransaction<T>(
    options: { dbRoleHasBypassRls: boolean; forceRowLevelSecurity: boolean; isLocal: boolean },
    fn: (tenantId: string) => T,
  ): { setConfigSql: string; result: T } {
    if (options.dbRoleHasBypassRls) {
      throw new ForbiddenException('Role database aplikasi tidak boleh memiliki BYPASSRLS');
    }
    if (!options.forceRowLevelSecurity || !options.isLocal) {
      throw new BadRequestException('RLS wajib FORCE ROW LEVEL SECURITY dan set_config(..., true)');
    }
    const ctx = this.getCurrentTenant();
    if (!ctx) {
      throw new ForbiddenException('Tenant context kosong di dalam transaksi RLS');
    }
    const setConfigSql = `SELECT set_config('app.tenant_id', '${ctx.tenantId}', true)`;
    return { setConfigSql, result: fn(ctx.tenantId) };
  }

  consumeTenantQuota(tenantSlug: string, limitPerWindow = 5): { remaining: number } {
    const used = this.tenantBuckets.get(tenantSlug) ?? 0;
    if (used >= limitPerWindow) {
      throw new HttpException(
        `Noisy neighbor guard: kuota tenant ${tenantSlug} habis`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    this.tenantBuckets.set(tenantSlug, used + 1);
    return { remaining: limitPerWindow - (used + 1) };
  }
}
