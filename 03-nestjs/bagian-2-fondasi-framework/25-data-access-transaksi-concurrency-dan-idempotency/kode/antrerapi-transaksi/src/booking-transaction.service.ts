import { createHash } from 'node:crypto';
import { ConflictException, Injectable } from '@nestjs/common';

export interface CreateBookingInput {
  readonly tenantSlug: string;
  readonly staffId: string;
  readonly slotIso: string;
  readonly customerName: string;
  readonly expectedSlotVersion?: number;
}

export interface BookingRecord {
  readonly id: string;
  readonly tenantSlug: string;
  readonly staffId: string;
  readonly slotIso: string;
  readonly customerName: string;
  readonly version: number;
}

// Simulasi in-memory untuk pengujian cepat tanpa PostgreSQL; lihat pg-booking.repository.ts untuk transaksi DB nyata.
@Injectable()
export class BookingTransactionService {
  private readonly bookings = new Map<string, BookingRecord>();
  private readonly slotVersions = new Map<string, number>();
  private readonly idempotencyStore = new Map<
    string,
    { readonly hash: string; readonly record: BookingRecord }
  >();
  private readonly lockQueues = new Map<string, Promise<void>>();

  async createBooking(
    idempotencyKey: string,
    input: CreateBookingInput
  ): Promise<{ readonly replayed: boolean; readonly booking: BookingRecord }> {
    const slotKey = `${input.tenantSlug}:${input.staffId}:${input.slotIso}`;
    const payloadHash = createHash('sha256')
      .update(`${slotKey}:${input.customerName}`)
      .digest('hex');

    const cached = this.idempotencyStore.get(idempotencyKey);
    if (cached) {
      if (cached.hash !== payloadHash) {
        throw new ConflictException({
          type: 'https://antrerapi.test/errors/idempotency-conflict',
          title: 'Idempotency Conflict',
          status: 409,
          detail: 'Idempotency-Key sudah digunakan dengan payload berbeda.',
        });
      }
      return { replayed: true, booking: cached.record };
    }

    return this.withSlotLock(slotKey, async () => {
      // Simulasi operasi async DB di dalam interactive transaction + lock.
      await Promise.resolve();

      const currentVersion = this.slotVersions.get(slotKey) ?? 1;
      if (
        input.expectedSlotVersion !== undefined &&
        input.expectedSlotVersion !== currentVersion
      ) {
        throw new ConflictException({
          type: 'https://antrerapi.test/errors/optimistic-conflict',
          title: 'Optimistic Locking Conflict',
          status: 409,
          detail: 'Versi slot telah berubah oleh transaksi lain.',
        });
      }

      if (this.bookings.has(slotKey)) {
        throw new ConflictException({
          type: 'https://antrerapi.test/errors/double-booking',
          title: 'Slot Already Booked',
          status: 409,
          detail: `Slot ${input.slotIso} untuk ${input.staffId} sudah terisi.`,
        });
      }

      const booking: BookingRecord = {
        id: `BK-${this.bookings.size + 1}`,
        tenantSlug: input.tenantSlug,
        staffId: input.staffId,
        slotIso: input.slotIso,
        customerName: input.customerName,
        version: currentVersion + 1,
      };
      this.bookings.set(slotKey, booking);
      this.slotVersions.set(slotKey, booking.version);
      this.idempotencyStore.set(idempotencyKey, {
        hash: payloadHash,
        record: booking,
      });

      return { replayed: false, booking };
    });
  }

  private async withSlotLock<T>(
    key: string,
    work: () => Promise<T>
  ): Promise<T> {
    const prev = this.lockQueues.get(key) ?? Promise.resolve();
    let release!: () => void;
    const next = new Promise<void>((resolve) => {
      release = resolve;
    });
    this.lockQueues.set(key, next);
    await prev;
    try {
      return await work();
    } finally {
      release();
    }
  }
}
