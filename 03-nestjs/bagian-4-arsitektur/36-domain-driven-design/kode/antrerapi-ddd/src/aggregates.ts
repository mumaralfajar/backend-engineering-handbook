import { ConflictException } from '@nestjs/common';
import { Money, TenantId, TimeRange } from './value-objects.js';

export interface DomainEventRecord {
  name: string;
  aggregateId: string;
  occurredAt: Date;
}

export class BookingAggregate {
  readonly id: string;
  readonly tenantId: TenantId;
  readonly dpAmount: Money;
  private slot: TimeRange;
  private status: 'CONFIRMED' | 'CANCELLED' = 'CONFIRMED';
  private rescheduleCount = 0;
  private readonly events: DomainEventRecord[] = [];

  constructor(id: string, tenantId: TenantId, slot: TimeRange, dpAmount: Money) {
    this.id = id;
    this.tenantId = tenantId;
    this.slot = slot;
    this.dpAmount = dpAmount;
  }

  get currentStatus(): 'CONFIRMED' | 'CANCELLED' {
    return this.status;
  }

  get currentRescheduleCount(): number {
    return this.rescheduleCount;
  }

  get currentSlot(): TimeRange {
    return this.slot;
  }

  reschedule(nextSlot: TimeRange, now: Date): void {
    if (this.status !== 'CONFIRMED') {
      throw new ConflictException('Booking yang sudah dibatalkan tidak dapat di-reschedule');
    }
    if (this.rescheduleCount >= 2) {
      throw new ConflictException('BR-13: Batas reschedule maksimal 2 kali telah tercapai');
    }
    const diffHours = (this.slot.startsAt.getTime() - now.getTime()) / (1000 * 60 * 60);
    if (diffHours < 3) {
      throw new ConflictException('BR-13: Reschedule minimal 3 jam sebelum jadwal mulai');
    }
    this.slot = nextSlot;
    this.rescheduleCount += 1;
    this.events.push({ name: 'BookingRescheduled', aggregateId: this.id, occurredAt: now });
  }

  cancel(now: Date, minCancelHours: number): void {
    if (this.status === 'CANCELLED') {
      throw new ConflictException('Booking sudah berstatus CANCELLED');
    }
    const diffHours = (this.slot.startsAt.getTime() - now.getTime()) / (1000 * 60 * 60);
    if (diffHours < minCancelHours) {
      throw new ConflictException('Melewati batas waktu pembatalan');
    }
    this.status = 'CANCELLED';
    this.events.push({ name: 'BookingCancelled', aggregateId: this.id, occurredAt: now });
  }

  pullDomainEvents(): DomainEventRecord[] {
    return this.events.splice(0, this.events.length);
  }
}

export class SubscriptionAggregate {
  readonly id: string;
  private status: 'ACTIVE' | 'PAST_DUE' | 'SUSPENDED' = 'ACTIVE';

  constructor(id: string) {
    this.id = id;
  }

  get currentStatus(): 'ACTIVE' | 'PAST_DUE' | 'SUSPENDED' {
    return this.status;
  }

  markPastDue(): void {
    if (this.status === 'SUSPENDED') {
      throw new ConflictException('Subscription suspended tidak bisa kembali ke PAST_DUE');
    }
    this.status = 'PAST_DUE';
  }

  suspend(): void {
    if (this.status !== 'PAST_DUE') {
      throw new ConflictException('BR-26: Hanya subscription PAST_DUE yang dapat di-suspend');
    }
    this.status = 'SUSPENDED';
  }
}
