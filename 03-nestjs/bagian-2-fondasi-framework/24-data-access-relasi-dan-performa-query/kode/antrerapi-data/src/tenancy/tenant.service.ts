// File: antrerapi-data/src/tenancy/tenant.service.ts
import { Global, Inject, Injectable, Module, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';

export interface TenantContext {
  id: string;
  slug: string;
  timezone: string;
}

@Injectable()
export class TenantService {
  private readonly prisma: PrismaService;

  public constructor(@Inject(PrismaService) prisma: PrismaService) {
    this.prisma = prisma;
  }

  /** Semua query bisnis berangkat dari sini: tenantId tidak pernah diambil dari body atau query. */
  public async requireBySlug(tenantSlug: string): Promise<TenantContext> {
    const normalized = tenantSlug.trim().toLowerCase();
    // Parameter path juga input: %00 yang lolos ke query membuat PostgreSQL error (500).
    if (!/^[a-z0-9-]{1,60}$/.test(normalized)) {
      throw new NotFoundException('Tenant tidak ditemukan.');
    }
    const tenant = await this.prisma.tenant.findUnique({
      where: { slug: normalized },
      select: { id: true, slug: true, timezone: true },
    });
    if (!tenant) {
      throw new NotFoundException(`Tenant ${normalized} tidak ditemukan.`);
    }
    return tenant;
  }
}

@Global()
@Module({ providers: [TenantService], exports: [TenantService] })
export class TenancyModule {}
