import { Injectable } from '@nestjs/common';
import { InternalBillingStore } from './internal/billing.store.js';

@Injectable()
export class BillingPublicApi {
  private readonly store = new InternalBillingStore();

  canCreateBooking(tenantId: string): boolean {
    const { used, limit } = this.store.getUsage(tenantId);
    return used < limit;
  }

  recordBookingUsage(tenantId: string): void {
    this.store.increment(tenantId);
  }
}
