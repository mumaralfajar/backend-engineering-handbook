import { ConflictException, Injectable } from '@nestjs/common';

export class M3Money {
  readonly amountIdr: bigint;
  private constructor(amountIdr: bigint) {
    this.amountIdr = amountIdr;
  }
  static idr(amount: bigint): M3Money {
    if (amount < 0n) throw new Error('Nominal Money negatif');
    return new M3Money(amount);
  }
  toMidtransString(): string {
    return `${this.amountIdr.toString()}.00`;
  }
}

export class M3TimeRange {
  readonly startsAt: Date;
  readonly endsAt: Date;
  private constructor(startsAt: Date, endsAt: Date) {
    this.startsAt = startsAt;
    this.endsAt = endsAt;
  }
  static create(startsAt: Date, endsAt: Date): M3TimeRange {
    if (startsAt.getTime() >= endsAt.getTime()) throw new Error('startsAt wajib < endsAt');
    return new M3TimeRange(startsAt, endsAt);
  }
}

export class M3BookingAggregate {
  readonly id: string;
  readonly tenantId: string;
  private slot: M3TimeRange;
  private status: 'CONFIRMED' | 'CANCELLED' = 'CONFIRMED';
  private reschedules = 0;

  constructor(id: string, tenantId: string, slot: M3TimeRange) {
    this.id = id;
    this.tenantId = tenantId;
    this.slot = slot;
  }

  get currentReschedules(): number {
    return this.reschedules;
  }

  get currentStatus(): 'CONFIRMED' | 'CANCELLED' {
    return this.status;
  }

  reschedule(nextSlot: M3TimeRange, now: Date): void {
    if (this.status !== 'CONFIRMED') throw new ConflictException('Booking sudah dibatalkan');
    if (this.reschedules >= 2) throw new ConflictException('BR-13: Maksimal 2x reschedule');
    if ((this.slot.startsAt.getTime() - now.getTime()) / 3600000 < 3) {
      throw new ConflictException('BR-13: Minimal 3 jam sebelum jadwal mulai');
    }
    this.slot = nextSlot;
    this.reschedules += 1;
  }

  cancel(): void {
    this.status = 'CANCELLED';
  }
}

@Injectable()
export class M3ArchitectureDddService {
  private readonly bookings = new Map<string, M3BookingAggregate>();
  private readonly dashboardViews = new Map<string, { bookingsToday: number; revenueIdr: number }>();
  private readonly projectedEvents = new Set<string>();

  constructor() {
    this.bookings.set(
      'bk-m3-1',
      new M3BookingAggregate(
        'bk-m3-1',
        'ten-a',
        M3TimeRange.create(new Date('2026-12-20T09:00:00Z'), new Date('2026-12-20T10:00:00Z')),
      ),
    );
  }

  rescheduleAggregate(id: string, startsAt: string, endsAt: string, now: string): { id: string; reschedules: number } {
    const agg = this.bookings.get(id)!;
    agg.reschedule(M3TimeRange.create(new Date(startsAt), new Date(endsAt)), new Date(now));
    return { id: agg.id, reschedules: agg.currentReschedules };
  }

  projectDashboardEvent(eventId: string, tenantId: string, revenueIdr: number): { bookingsToday: number; revenueIdr: number } {
    if (!this.projectedEvents.has(eventId)) {
      this.projectedEvents.add(eventId);
      const cur = this.dashboardViews.get(tenantId) ?? { bookingsToday: 0, revenueIdr: 0 };
      this.dashboardViews.set(tenantId, {
        bookingsToday: cur.bookingsToday + 1,
        revenueIdr: cur.revenueIdr + revenueIdr,
      });
    }
    return this.dashboardViews.get(tenantId)!;
  }

  getDashboardView(tenantId: string): { bookingsToday: number; revenueIdr: number } {
    return this.dashboardViews.get(tenantId) ?? { bookingsToday: 0, revenueIdr: 0 };
  }

  checkModularBoundary(importLine: string): boolean {
    return !/from\s+['"]\.\.[^'"]*\/internal\/[^'"]+['"]/.test(importLine);
  }
}
