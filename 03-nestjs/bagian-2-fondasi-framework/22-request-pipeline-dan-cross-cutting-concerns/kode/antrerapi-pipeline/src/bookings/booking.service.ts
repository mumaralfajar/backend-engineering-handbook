// File: antrerapi-pipeline/src/bookings/booking.service.ts
import { Inject, Injectable, Logger, NotFoundException } from '@nestjs/common';
import type { Tenant } from '../tenancy/tenant-directory.js';
import { BookingNotifier } from './booking-notifier.js';
import type { CreateBookingInput } from './booking.schemas.js';
import { CLOCK, type Clock } from './clock.js';

export interface Booking {
  id: string;
  tenant: string;
  timeZone: Tenant['timeZone'];
  customerName: string;
  serviceCode: CreateBookingInput['serviceCode'];
  startsAt: string;
  priceIdr: string;
  createdAt: string;
}

const PRICES_IDR: Record<CreateBookingInput['serviceCode'], bigint> = {
  'CUT-BASIC': 85_000n,
  CREAMBATH: 120_000n,
};

const DEPOSIT_PERCENT = 30n;

@Injectable()
export class BookingService {
  private readonly logger = new Logger(BookingService.name);
  private readonly bookings: Booking[] = [];
  private readonly clock: Clock;

  private readonly notifier: BookingNotifier;

  constructor(
    @Inject(CLOCK) clock: Clock,
    @Inject(BookingNotifier) notifier: BookingNotifier,
  ) {
    this.clock = clock;
    this.notifier = notifier;
  }

  list(tenant: Tenant): Booking[] {
    return this.bookings.filter((booking) => booking.tenant === tenant.slug);
  }

  async create(tenant: Tenant, input: CreateBookingInput): Promise<Booking> {
    // Meniru operasi I/O: konteks request harus bertahan melewati await.
    await new Promise((resolve) => setImmediate(resolve));

    const booking: Booking = {
      id: `BKG-${this.bookings.length + 1}`,
      tenant: tenant.slug,
      timeZone: tenant.timeZone,
      customerName: input.customerName,
      serviceCode: input.serviceCode,
      startsAt: new Date(input.startsAt).toISOString(),
      priceIdr: PRICES_IDR[input.serviceCode].toString(),
      createdAt: this.clock.now().toISOString(),
    };
    this.bookings.push(booking);
    // Nama pelanggan sengaja tidak dicatat; ID cukup untuk menelusuri.
    this.logger.log({ bookingId: booking.id }, 'booking dibuat');
    await this.notifier.bookingCreated(booking.id);
    return booking;
  }

  // BR-17: DP dibulatkan ke atas ke kelipatan Rp1.000 dan tidak melebihi harga.
  quoteDeposit(tenant: Tenant, id: string): { bookingId: string; depositIdr: string } {
    const booking = this.list(tenant).find((item) => item.id === id);
    if (!booking) {
      throw new NotFoundException(`Booking ${id} tidak ditemukan.`);
    }
    const price = BigInt(booking.priceIdr);
    const rounded = ((price * DEPOSIT_PERCENT + 99_999n) / 100_000n) * 1_000n;
    return { bookingId: id, depositIdr: (rounded < price ? rounded : price).toString() };
  }
}
