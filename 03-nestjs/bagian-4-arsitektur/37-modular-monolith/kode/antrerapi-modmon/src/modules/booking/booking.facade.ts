import { HttpException, Injectable } from '@nestjs/common';
import { BillingPublicApi } from '../billing/index.js';

@Injectable()
export class BookingFacade {
  private readonly billing: BillingPublicApi;

  constructor(billing: BillingPublicApi) {
    this.billing = billing;
  }

  createBooking(tenantId: string, bookingId: string): { bookingId: string; status: string } {
    if (!this.billing.canCreateBooking(tenantId)) {
      throw new HttpException('BR-23: Kuota booking bulanan habis', 402);
    }
    this.billing.recordBookingUsage(tenantId);
    return { bookingId, status: 'CONFIRMED' };
  }
}
