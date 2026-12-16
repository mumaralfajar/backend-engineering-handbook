import { ConflictException, HttpStatus, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { BookingStore, type BookingEntity } from './booking.store.js';
import { CLOCK, type ClockFn } from './clock.token.js';

const CANCEL_CUTOFF_MS = 2 * 60 * 60 * 1000; // 2 jam sebelum jadwal

@Injectable()
export class BookingService {
  constructor(
    @Inject(BookingStore) private readonly store: BookingStore,
    @Inject(CLOCK) private readonly clock: ClockFn,
  ) {}

  getOrThrow(tenantSlug: string, id: string): BookingEntity {
    const found = this.store.findByTenantAndId(tenantSlug, id);
    if (!found) {
      throw new NotFoundException({
        type: 'https://antrerapi.test/errors/booking-not-found',
        title: 'Not Found',
        status: HttpStatus.NOT_FOUND,
        detail: `Booking ${id} tidak ditemukan pada tenant ${tenantSlug}.`,
      });
    }
    return found;
  }

  cancel(tenantSlug: string, id: string): BookingEntity {
    const booking = this.getOrThrow(tenantSlug, id);
    const startsAtMs = Date.parse(booking.startsAtIso);
    const nowMs = this.clock().getTime();

    if (startsAtMs - nowMs < CANCEL_CUTOFF_MS) {
      throw new ConflictException({
        type: 'https://antrerapi.test/errors/cancel-cutoff-passed',
        title: 'Conflict',
        status: HttpStatus.CONFLICT,
        detail: 'Pembatalan tidak diizinkan kurang dari 2 jam sebelum jadwal.',
      });
    }

    booking.status = 'CANCELLED';
    return this.store.save(booking);
  }
}
