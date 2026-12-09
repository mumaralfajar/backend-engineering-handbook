// File: antrerapi-data/src/customer/customer.controller.ts
import { Controller, Get, Inject, Param, Query } from '@nestjs/common';
import { z } from 'zod';
import { type Page, pageQuerySchema, parseOrThrow } from '../common/validation.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { TenantService } from '../tenancy/tenant.service.js';
import { countCustomers, CUSTOMER_SORTS, searchCustomers } from './customer-search.query.js';

const customerQuerySchema = pageQuerySchema.extend({
  q: z
    .string()
    .min(1)
    .max(80)
    .refine((value) => !value.includes('\u0000'), 'Tidak boleh berisi karakter NUL.')
    .optional(),
  sort: z.enum(CUSTOMER_SORTS).default('name'),
});

export interface CustomerDto {
  id: string;
  name: string;
  visitCount: number;
  lastVisitAt: string | null;
}

@Controller('api/v1/tenants/:tenantSlug/customers')
export class CustomerController {
  private readonly prisma: PrismaService;
  private readonly tenants: TenantService;

  public constructor(
    @Inject(PrismaService) prisma: PrismaService,
    @Inject(TenantService) tenants: TenantService,
  ) {
    this.prisma = prisma;
    this.tenants = tenants;
  }

  @Get()
  public async search(
    @Param('tenantSlug') tenantSlug: string,
    @Query() rawQuery: unknown,
  ): Promise<Page<CustomerDto>> {
    const { page, size, q, sort } = parseOrThrow(customerQuerySchema, rawQuery);
    const { id: tenantId } = await this.tenants.requireBySlug(tenantSlug);
    const params = { tenantId, search: q, sort, limit: size, offset: (page - 1) * size };
    const [rows, total] = await Promise.all([
      searchCustomers(this.prisma, params),
      countCustomers(this.prisma, params),
    ]);
    return {
      // count() dari raw query bertipe bigint, yang tidak bisa diserialisasi JSON.
      data: rows.map((row) => ({
        id: row.id,
        name: row.name,
        visitCount: Number(row.visit_count),
        lastVisitAt: row.last_visit_at?.toISOString() ?? null,
      })),
      page,
      size,
      total,
    };
  }
}
