// File: antrerapi-data/src/catalog/catalog.service.ts
import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { Page } from '../common/validation.js';
import { mapPrismaErrorToHttp } from '../prisma/prisma-errors.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { TenantService } from '../tenancy/tenant.service.js';
import {
  type CreateServiceInput,
  type ServiceItemDto,
  toServiceItemDto,
  type UpdateServiceInput,
} from './catalog.dto.js';

const serviceSelection = {
  id: true,
  code: true,
  name: true,
  durationMinutes: true,
  bufferMinutes: true,
  priceIdr: true,
  isActive: true,
  createdAt: true,
  updatedAt: true,
} as const;

@Injectable()
export class CatalogService {
  private readonly prisma: PrismaService;
  private readonly tenants: TenantService;

  public constructor(
    @Inject(PrismaService) prisma: PrismaService,
    @Inject(TenantService) tenants: TenantService,
  ) {
    this.prisma = prisma;
    this.tenants = tenants;
  }

  /** Offset pagination: katalog kecil, dan UI admin butuh nomor halaman. */
  public async listByTenantSlug(
    tenantSlug: string,
    page: number,
    size: number,
  ): Promise<Page<ServiceItemDto>> {
    const tenant = await this.tenants.requireBySlug(tenantSlug);
    const where = { tenantId: tenant.id, isActive: true };
    const [rows, total] = await Promise.all([
      this.prisma.serviceItem.findMany({
        where,
        // code unik per tenant, jadi urutannya deterministik.
        orderBy: { code: 'asc' },
        skip: (page - 1) * size,
        take: size,
        select: serviceSelection,
      }),
      this.prisma.serviceItem.count({ where }),
    ]);
    return { data: rows.map((row) => toServiceItemDto(tenant.slug, row)), page, size, total };
  }

  public async getByCode(tenantSlug: string, code: string): Promise<ServiceItemDto> {
    const tenant = await this.tenants.requireBySlug(tenantSlug);
    const normalizedCode = this.normalizeCode(code);
    const row = await this.prisma.serviceItem.findUnique({
      where: { tenantId_code: { tenantId: tenant.id, code: normalizedCode } },
      select: serviceSelection,
    });
    if (!row) {
      throw new NotFoundException(`Layanan ${normalizedCode} tidak ditemukan.`);
    }
    return toServiceItemDto(tenant.slug, row);
  }

  public async create(tenantSlug: string, input: CreateServiceInput): Promise<ServiceItemDto> {
    const tenant = await this.tenants.requireBySlug(tenantSlug);
    const normalizedCode = input.code.trim().toUpperCase();
    try {
      const created = await this.prisma.serviceItem.create({
        data: {
          tenantId: tenant.id,
          code: normalizedCode,
          name: input.name,
          durationMinutes: input.durationMinutes,
          bufferMinutes: input.bufferMinutes,
          priceIdr: BigInt(input.priceIdr),
        },
        select: serviceSelection,
      });
      return toServiceItemDto(tenant.slug, created);
    } catch (error: unknown) {
      mapPrismaErrorToHttp(error, `Layanan ${normalizedCode}`);
    }
  }

  public async update(
    tenantSlug: string,
    code: string,
    input: UpdateServiceInput,
  ): Promise<ServiceItemDto> {
    const tenant = await this.tenants.requireBySlug(tenantSlug);
    const normalizedCode = this.normalizeCode(code);
    try {
      const updated = await this.prisma.serviceItem.update({
        where: { tenantId_code: { tenantId: tenant.id, code: normalizedCode } },
        data: {
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.durationMinutes !== undefined ? { durationMinutes: input.durationMinutes } : {}),
          ...(input.bufferMinutes !== undefined ? { bufferMinutes: input.bufferMinutes } : {}),
          ...(input.priceIdr !== undefined ? { priceIdr: BigInt(input.priceIdr) } : {}),
          ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
        },
        select: serviceSelection,
      });
      return toServiceItemDto(tenant.slug, updated);
    } catch (error: unknown) {
      mapPrismaErrorToHttp(error, `Layanan ${normalizedCode}`);
    }
  }

  public async remove(tenantSlug: string, code: string): Promise<void> {
    const tenant = await this.tenants.requireBySlug(tenantSlug);
    const normalizedCode = this.normalizeCode(code);
    try {
      await this.prisma.serviceItem.delete({
        where: { tenantId_code: { tenantId: tenant.id, code: normalizedCode } },
      });
    } catch (error: unknown) {
      mapPrismaErrorToHttp(error, `Layanan ${normalizedCode}`);
    }
  }

  private normalizeCode(code: string): string {
    const normalized = code.trim().toUpperCase();
    if (!/^[A-Z0-9-]{2,32}$/.test(normalized)) {
      throw new NotFoundException('Layanan tidak ditemukan.');
    }
    return normalized;
  }
}
