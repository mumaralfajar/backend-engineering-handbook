// File: antrerapi-data/src/availability/availability.service.ts
import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { Clock } from '../common/clock.js';
import { startOfLocalDay } from '../common/local-time.js';
import { BookingStatus } from '../generated/prisma/enums.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { TenantService } from '../tenancy/tenant.service.js';
import { computeSlots } from './slots.js';

// Sama dengan CHECK bookings_max_block_check di migration.
const MAX_BLOCK_MINUTES = 600;
const MAX_BUFFER_MINUTES = 120;
const BOOKING_WINDOW_DAYS = 60;
const BLOCKING_STATUSES = [
  BookingStatus.PENDING_PAYMENT,
  BookingStatus.CONFIRMED,
  BookingStatus.CHECKED_IN,
];

export interface AvailabilityDto {
  date: string;
  serviceCode: string;
  staff: Array<{ staffId: string; displayName: string; slots: string[] }>;
}

@Injectable()
export class AvailabilityService {
  private readonly prisma: PrismaService;
  private readonly tenants: TenantService;
  private readonly clock: Clock;

  public constructor(
    @Inject(PrismaService) prisma: PrismaService,
    @Inject(TenantService) tenants: TenantService,
    @Inject(Clock) clock: Clock,
  ) {
    this.prisma = prisma;
    this.tenants = tenants;
    this.clock = clock;
  }

  public async find(tenantSlug: string, serviceCode: string, date: string): Promise<AvailabilityDto> {
    const tenant = await this.tenants.requireBySlug(tenantSlug);
    const service = await this.prisma.serviceItem.findUnique({
      where: { tenantId_code: { tenantId: tenant.id, code: serviceCode } },
      select: { id: true, durationMinutes: true, bufferMinutes: true, isActive: true },
    });
    if (!service?.isActive) {
      throw new NotFoundException('Layanan tidak ditemukan.');
    }

    const now = this.clock.now();
    const today = Temporal.Instant.fromEpochMilliseconds(now.getTime())
      .toZonedDateTimeISO(tenant.timezone)
      .toPlainDate();
    const lastBookableDate = today.add({ days: BOOKING_WINDOW_DAYS }).toString();
    if (date < today.toString() || date > lastBookableDate) {
      return { date, serviceCode, staff: [] };
    }

    const dayStart = startOfLocalDay(date, tenant.timezone);
    const dayEnd = startOfLocalDay(date, tenant.timezone, 1);
    // Staf yang mampu beserta booking-nya diambil sekaligus: jumlah query tetap,
    // tidak bertambah mengikuti jumlah staf.
    const staff = await this.prisma.staff.findMany({
      where: {
        tenantId: tenant.id,
        isActive: true,
        serviceLinks: { some: { serviceId: service.id } },
      },
      orderBy: [{ displayName: 'asc' }, { id: 'asc' }],
      select: {
        id: true,
        displayName: true,
        workStartMinute: true,
        workEndMinute: true,
        bookings: {
          where: {
            status: { in: BLOCKING_STATUSES },
            // Batas bawah startsAt membuat index hanya membaca booking di sekitar hari itu.
            // Tanpanya, seluruh riwayat staf dibaca lalu disaring.
            startsAt: {
              gte: new Date(dayStart.getTime() - MAX_BLOCK_MINUTES * 60_000),
              // Jeda sebuah slot boleh melewati tengah malam.
              lt: new Date(dayEnd.getTime() + MAX_BUFFER_MINUTES * 60_000),
            },
            blockedUntil: { gt: dayStart },
          },
          select: { startsAt: true, blockedUntil: true },
        },
      },
    });

    return {
      date,
      serviceCode,
      staff: staff.map((member) => ({
        staffId: member.id,
        displayName: member.displayName,
        slots: computeSlots({
          date,
          timeZone: tenant.timezone,
          workStartMinute: member.workStartMinute,
          workEndMinute: member.workEndMinute,
          durationMinutes: service.durationMinutes,
          bufferMinutes: service.bufferMinutes,
          now,
          busy: member.bookings,
        }),
      })),
    };
  }
}
