import { Injectable } from '@nestjs/common';

export interface DashboardSummaryView {
  tenantId: string;
  bookingsToday: number;
  completedCount: number;
  revenueIdr: number;
}

export interface LedgerEvent {
  seq: number;
  type: 'DEBIT' | 'CREDIT';
  amount: number;
}

@Injectable()
export class CqrsService {
  private readonly writeBookings = new Map<string, { tenantId: string; amountIdr: number; completed: boolean }>();
  private readonly readDashboard = new Map<string, DashboardSummaryView>();
  private readonly appliedEventIds = new Set<string>();

  createBooking(eventId: string, bookingId: string, tenantId: string, amountIdr: number): { bookingId: string } {
    this.writeBookings.set(bookingId, { tenantId, amountIdr, completed: false });
    this.projectCreated(eventId, tenantId);
    return { bookingId };
  }

  completeBooking(eventId: string, bookingId: string): { bookingId: string; completed: boolean } {
    const bk = this.writeBookings.get(bookingId);
    if (!bk) throw new Error(`Booking tidak ditemukan: ${bookingId}`);
    bk.completed = true;
    this.projectCompleted(eventId, bk.tenantId, bk.amountIdr);
    return { bookingId, completed: true };
  }

  getDashboard(tenantId: string): DashboardSummaryView {
    return (
      this.readDashboard.get(tenantId) ?? {
        tenantId,
        bookingsToday: 0,
        completedCount: 0,
        revenueIdr: 0,
      }
    );
  }

  private projectCreated(eventId: string, tenantId: string): void {
    if (this.appliedEventIds.has(eventId)) return;
    this.appliedEventIds.add(eventId);
    const cur = this.getDashboard(tenantId);
    this.readDashboard.set(tenantId, { ...cur, bookingsToday: cur.bookingsToday + 1 });
  }

  private projectCompleted(eventId: string, tenantId: string, amountIdr: number): void {
    if (this.appliedEventIds.has(eventId)) return;
    this.appliedEventIds.add(eventId);
    const cur = this.getDashboard(tenantId);
    this.readDashboard.set(tenantId, {
      ...cur,
      completedCount: cur.completedCount + 1,
      revenueIdr: cur.revenueIdr + amountIdr,
    });
  }

  static replayWithSnapshot(
    snapshot: { atSeq: number; balance: number },
    events: LedgerEvent[],
  ): number {
    let balance = snapshot.balance;
    for (const ev of events) {
      if (ev.seq <= snapshot.atSeq) continue;
      balance += ev.type === 'CREDIT' ? ev.amount : -ev.amount;
    }
    return balance;
  }
}
