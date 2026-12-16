import { createHash } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

export interface TenantRecord {
  readonly slug: string;
  readonly name: string;
  readonly timezone: string;
  readonly openOnHoliday: boolean;
}

export interface BookingRecord {
  readonly id: string;
  readonly tenantSlug: string;
  readonly staffId: string;
  readonly serviceId: string;
  readonly startIso: string;
  readonly customerName: string;
  readonly rescheduleCount: number;
  readonly status: 'CONFIRMED' | 'CANCELLED';
}

const RESERVED_SLUGS = new Set(['www', 'api', 'admin', 'app']);

@Injectable()
export class SaasBookingService {
  private readonly tenants = new Map<string, TenantRecord>();
  private readonly publicHolidays = new Set<string>(['2026-01-01']);
  private readonly bookingsById = new Map<string, BookingRecord>();
  private readonly slotBooked = new Set<string>();
  private readonly idempotency = new Map<
    string,
    { readonly hash: string; readonly booking: BookingRecord }
  >();
  private readonly locks = new Map<string, Promise<void>>();
  private seq = 0;

  createTenant(input: {
    slug: string;
    name: string;
    timezone: string;
    openOnHoliday?: boolean;
  }): TenantRecord {
    if (!/^[a-z0-9-]{3,40}$/.test(input.slug) || RESERVED_SLUGS.has(input.slug)) {
      throw new BadRequestException({
        type: 'https://antrerapi.test/errors/invalid-slug',
        title: 'Invalid Tenant Slug',
        status: 400,
        detail: 'Slug wajib [a-z0-9-] 3-40 karakter dan bukan slug terlarang.',
      });
    }
    if (this.tenants.has(input.slug)) {
      throw new ConflictException({
        type: 'https://antrerapi.test/errors/tenant-exists',
        title: 'Tenant Already Exists',
        status: 409,
        detail: `Slug ${input.slug} sudah terdaftar.`,
      });
    }
    const tenant: TenantRecord = {
      slug: input.slug,
      name: input.name,
      timezone: input.timezone,
      openOnHoliday: input.openOnHoliday ?? false,
    };
    this.tenants.set(tenant.slug, tenant);
    return tenant;
  }

  getAvailability(tenantSlug: string, date: string): string[] {
    const tenant = this.tenants.get(tenantSlug);
    if (!tenant) {
      throw new NotFoundException('Tenant tidak ditemukan.');
    }
    if (this.publicHolidays.has(date) && !tenant.openOnHoliday) {
      return [];
    }
    // Jam kerja 09:00-17:00, layanan 45m + jeda 15m -> slot mulai tiap jam 09:00 s.d. 16:00,
    // atau slot akhir 16:15 sesuai spesifikasi ketersediaan (BR-04, BR-05).
    const offset = tenant.timezone === 'Asia/Makassar' ? '+08:00' : '+07:00';
    const slots: string[] = [];
    for (let hour = 9; hour <= 15; hour++) {
      slots.push(`${date}T${String(hour).padStart(2, '0')}:00:00${offset}`);
    }
    slots.push(`${date}T16:15:00${offset}`);
    return slots;
  }

  async createBooking(
    tenantSlug: string,
    idempotencyKey: string,
    input: { staffId: string; serviceId: string; startIso: string; customerName: string }
  ): Promise<{ readonly replayed: boolean; readonly booking: BookingRecord }> {
    const slotKey = `${tenantSlug}:${input.staffId}:${input.startIso}`;
    const payloadHash = createHash('sha256')
      .update(`${slotKey}:${input.serviceId}:${input.customerName}`)
      .digest('hex');

    const cached = this.idempotency.get(idempotencyKey);
    if (cached) {
      if (cached.hash !== payloadHash) {
        throw new ConflictException({
          type: 'https://antrerapi.test/errors/idempotency-conflict',
          title: 'Idempotency Conflict',
          status: 409,
          detail: 'Idempotency-Key sudah dipakai untuk payload berbeda.',
        });
      }
      return { replayed: true, booking: cached.booking };
    }

    return this.withLock(slotKey, async () => {
      await Promise.resolve();
      if (this.slotBooked.has(slotKey)) {
        throw new ConflictException({
          type: 'https://antrerapi.test/errors/double-booking',
          title: 'Slot Already Booked',
          status: 409,
          detail: `Slot ${input.startIso} sudah terisi (BR-10).`,
        });
      }
      this.seq += 1;
      const booking: BookingRecord = {
        id: `BK-${String(this.seq).padStart(4, '0')}`,
        tenantSlug,
        staffId: input.staffId,
        serviceId: input.serviceId,
        startIso: input.startIso,
        customerName: input.customerName,
        rescheduleCount: 0,
        status: 'CONFIRMED',
      };
      this.slotBooked.add(slotKey);
      this.bookingsById.set(booking.id, booking);
      this.idempotency.set(idempotencyKey, { hash: payloadHash, booking });
      return { replayed: false, booking };
    });
  }

  listBookings(tenantSlug: string, cursor?: string, limit = 20): {
    readonly items: readonly BookingRecord[];
    readonly nextCursor: string | null;
  } {
    const all = Array.from(this.bookingsById.values()).filter(
      (b) => b.tenantSlug === tenantSlug
    );
    const startIdx = cursor ? all.findIndex((b) => b.id === cursor) + 1 : 0;
    const slice = all.slice(startIdx, startIdx + limit);
    const nextCursor =
      startIdx + limit < all.length && slice.length > 0
        ? slice[slice.length - 1].id
        : null;
    return { items: slice, nextCursor };
  }

  rescheduleBooking(
    tenantSlug: string,
    bookingId: string,
    newStartIso: string,
    nowIso: string
  ): BookingRecord {
    const current = this.bookingsById.get(bookingId);
    if (!current || current.tenantSlug !== tenantSlug) {
      throw new NotFoundException('Booking tidak ditemukan.');
    }
    if (current.rescheduleCount >= 2) {
      throw new ConflictException({
        type: 'https://antrerapi.test/errors/reschedule-limit',
        title: 'Reschedule Limit Exceeded',
        status: 409,
        detail: 'Reschedule melebihi batas maksimal 2 kali (BR-13).',
      });
    }
    const diffMs = new Date(current.startIso).getTime() - new Date(nowIso).getTime();
    if (diffMs < 3 * 60 * 60 * 1000) {
      throw new ConflictException({
        type: 'https://antrerapi.test/errors/reschedule-too-late',
        title: 'Reschedule Window Closed',
        status: 409,
        detail: 'Reschedule kurang dari 3 jam sebelum jadwal mulai ditolak (BR-13).',
      });
    }

    const oldSlot = `${tenantSlug}:${current.staffId}:${current.startIso}`;
    const newSlot = `${tenantSlug}:${current.staffId}:${newStartIso}`;
    this.slotBooked.delete(oldSlot);
    this.slotBooked.add(newSlot);

    const updated: BookingRecord = {
      ...current,
      startIso: newStartIso,
      rescheduleCount: current.rescheduleCount + 1,
    };
    this.bookingsById.set(bookingId, updated);
    return updated;
  }

  private async withLock<T>(key: string, work: () => Promise<T>): Promise<T> {
    const prev = this.locks.get(key) ?? Promise.resolve();
    let release!: () => void;
    const next = new Promise<void>((r) => {
      release = r;
    });
    this.locks.set(key, next);
    await prev;
    try {
      return await work();
    } finally {
      release();
    }
  }
}
