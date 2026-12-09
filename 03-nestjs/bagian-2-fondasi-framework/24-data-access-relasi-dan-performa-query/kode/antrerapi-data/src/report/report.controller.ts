// File: antrerapi-data/src/report/report.controller.ts
import { Controller, Get, Inject, Param, Query } from '@nestjs/common';
import { z } from 'zod';
import { startOfLocalDay } from '../common/local-time.js';
import { dateParam, parseOrThrow } from '../common/validation.js';
import { dailyBookingReport } from '../generated/prisma/sql.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { TenantService } from '../tenancy/tenant.service.js';

const MAX_RANGE_DAYS = 92;

const reportQuerySchema = z
  .strictObject({ from: dateParam, to: dateParam })
  .refine(({ from, to }) => from <= to, { message: 'from tidak boleh sesudah to.', abort: true })
  .refine(
    ({ from, to }) =>
      Temporal.PlainDate.from(from).until(to, { largestUnit: 'days' }).days < MAX_RANGE_DAYS,
    { message: `Rentang maksimal ${MAX_RANGE_DAYS} hari.` },
  );

export interface DailyReportRowDto {
  day: string;
  staffId: string;
  staffName: string;
  totalBookings: number;
  revenueIdr: string;
}

@Controller('api/v1/tenants/:tenantSlug/reports')
export class ReportController {
  private readonly prisma: PrismaService;
  private readonly tenants: TenantService;

  public constructor(
    @Inject(PrismaService) prisma: PrismaService,
    @Inject(TenantService) tenants: TenantService,
  ) {
    this.prisma = prisma;
    this.tenants = tenants;
  }

  @Get('daily')
  public async daily(
    @Param('tenantSlug') tenantSlug: string,
    @Query() rawQuery: unknown,
  ): Promise<DailyReportRowDto[]> {
    const { from, to } = parseOrThrow(reportQuerySchema, rawQuery);
    const tenant = await this.tenants.requireBySlug(tenantSlug);
    const rows = await this.prisma.$queryRawTyped(
      dailyBookingReport(
        tenant.id,
        tenant.timezone,
        startOfLocalDay(from, tenant.timezone),
        startOfLocalDay(to, tenant.timezone, 1),
      ),
    );
    // TypedSQL menandai hasil ekspresi dan agregat sebagai boleh null.
    return rows.map((row) => ({
      day: row.day ?? '',
      staffId: row.staff_id,
      staffName: row.staff_name,
      totalBookings: Number(row.total_bookings ?? 0n),
      revenueIdr: (row.revenue_idr ?? 0n).toString(),
    }));
  }
}
