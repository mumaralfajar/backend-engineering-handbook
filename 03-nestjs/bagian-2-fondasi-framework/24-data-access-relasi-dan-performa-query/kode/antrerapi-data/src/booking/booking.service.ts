// File: antrerapi-data/src/booking/booking.service.ts
import { Inject, Injectable } from '@nestjs/common';
import { startOfLocalDay } from '../common/local-time.js';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { type TenantContext, TenantService } from '../tenancy/tenant.service.js';
import { decodeBookingCursor, encodeBookingCursor } from './booking-cursor.js';
import type { BookingListQuery, BookingPageDto } from './booking.dto.js';

// select bersarang: hanya kolom yang tampil di response, tanpa nomor telepon pelanggan.
const bookingSelection = {
  id: true,
  code: true,
  status: true,
  startsAt: true,
  endsAt: true,
  priceIdr: true,
  staff: { select: { displayName: true } },
  service: { select: { code: true } },
  customer: { select: { name: true } },
} satisfies Prisma.BookingSelect;

@Injectable()
export class BookingService {
  private readonly prisma: PrismaService;
  private readonly tenants: TenantService;

  public constructor(
    @Inject(PrismaService) prisma: PrismaService,
    @Inject(TenantService) tenants: TenantService,
  ) {
    this.prisma = prisma;
    this.tenants = tenants;
  }

  public async list(tenantSlug: string, query: BookingListQuery): Promise<BookingPageDto> {
    const tenant = await this.tenants.requireBySlug(tenantSlug);
    const rows = await this.prisma.booking.findMany({
      where: this.buildWhere(tenant, query),
      // startsAt tidak unik, jadi id wajib ikut sebagai tie-breaker.
      orderBy: [{ startsAt: 'desc' }, { id: 'desc' }],
      // Satu baris ekstra untuk tahu apakah masih ada halaman berikutnya, tanpa COUNT.
      take: query.limit + 1,
      select: bookingSelection,
    });

    const pageRows = rows.slice(0, query.limit);
    const last = pageRows.at(-1);
    return {
      data: pageRows.map((row) => ({
        id: row.id,
        code: row.code,
        status: row.status,
        startsAt: row.startsAt.toISOString(),
        endsAt: row.endsAt.toISOString(),
        priceIdr: row.priceIdr.toString(),
        staffName: row.staff.displayName,
        serviceCode: row.service.code,
        customerName: row.customer.name,
      })),
      nextCursor: rows.length > query.limit && last ? encodeBookingCursor(last) : null,
    };
  }

  private buildWhere(tenant: TenantContext, query: BookingListQuery): Prisma.BookingWhereInput {
    const conditions: Prisma.BookingWhereInput[] = [];
    if (query.from) {
      conditions.push({ startsAt: { gte: startOfLocalDay(query.from, tenant.timezone) } });
    }
    if (query.to) {
      conditions.push({ startsAt: { lt: startOfLocalDay(query.to, tenant.timezone, 1) } });
    }
    if (query.cursor !== undefined) {
      const cursor = decodeBookingCursor(query.cursor);
      // Syarat lte terlihat berlebihan, tetapi inilah yang menjadi batas pencarian index.
      // OR sendirian hanya menjadi Filter: semua baris sebelum cursor tetap dibaca.
      conditions.push(
        { startsAt: { lte: cursor.startsAt } },
        { OR: [{ startsAt: { lt: cursor.startsAt } }, { id: { lt: cursor.id } }] },
      );
    }
    return {
      tenantId: tenant.id,
      ...(query.status ? { status: query.status } : {}),
      ...(query.staffId ? { staffId: query.staffId } : {}),
      ...(query.customerId ? { customerId: query.customerId } : {}),
      AND: conditions,
    };
  }
}
