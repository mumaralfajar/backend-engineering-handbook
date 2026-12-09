// File: antrerapi-data/src/staff/staff.service.ts
import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { Page } from '../common/validation.js';
import { mapPrismaErrorToHttp } from '../prisma/prisma-errors.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { TenantService } from '../tenancy/tenant.service.js';

export interface StaffDto {
  id: string;
  displayName: string;
  serviceCodes: string[];
}

@Injectable()
export class StaffDirectoryService {
  private readonly prisma: PrismaService;
  private readonly tenants: TenantService;

  public constructor(
    @Inject(PrismaService) prisma: PrismaService,
    @Inject(TenantService) tenants: TenantService,
  ) {
    this.prisma = prisma;
    this.tenants = tenants;
  }

  public async list(tenantSlug: string, page: number, size: number): Promise<Page<StaffDto>> {
    const { id: tenantId } = await this.tenants.requireBySlug(tenantSlug);
    const where = { tenantId, isActive: true };
    const [rows, total] = await Promise.all([
      this.prisma.staff.findMany({
        where,
        orderBy: { displayName: 'asc' },
        skip: (page - 1) * size,
        take: size,
        // Satu query tambahan per tingkat relasi, berapa pun jumlah stafnya.
        select: {
          id: true,
          displayName: true,
          serviceLinks: {
            select: { service: { select: { code: true } } },
            orderBy: { service: { code: 'asc' } },
          },
        },
      }),
      this.prisma.staff.count({ where }),
    ]);
    return {
      data: rows.map((row) => ({
        id: row.id,
        displayName: row.displayName,
        serviceCodes: row.serviceLinks.map((link) => link.service.code),
      })),
      page,
      size,
      total,
    };
  }

  /** Idempoten: memberi kemampuan yang sudah dimiliki tidak membuat error. */
  public async assignService(tenantSlug: string, staffId: string, code: string): Promise<void> {
    const { tenantId, serviceId } = await this.requireStaffAndService(tenantSlug, staffId, code);
    try {
      await this.prisma.staffService.upsert({
        where: { tenantId_staffId_serviceId: { tenantId, staffId, serviceId } },
        update: {},
        // Nilai skalar dengan tenantId dari path. Composite foreign key menjadi jaring kedua.
        create: { tenantId, staffId, serviceId },
      });
    } catch (error: unknown) {
      mapPrismaErrorToHttp(error, `Kemampuan ${code}`);
    }
  }

  private async requireStaffAndService(
    tenantSlug: string,
    staffId: string,
    code: string,
  ): Promise<{ tenantId: string; serviceId: string }> {
    const { id: tenantId } = await this.tenants.requireBySlug(tenantSlug);
    const staff = await this.prisma.staff.findUnique({
      where: { tenantId_id: { tenantId, id: staffId } },
      select: { id: true },
    });
    if (!staff) {
      throw new NotFoundException('Staf tidak ditemukan.');
    }
    const service = await this.prisma.serviceItem.findUnique({
      where: { tenantId_code: { tenantId, code } },
      select: { id: true },
    });
    if (!service) {
      throw new NotFoundException('Layanan tidak ditemukan.');
    }
    return { tenantId, serviceId: service.id };
  }
}
