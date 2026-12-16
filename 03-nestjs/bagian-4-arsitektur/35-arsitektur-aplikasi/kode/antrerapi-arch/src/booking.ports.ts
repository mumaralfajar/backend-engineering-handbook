export const BOOKING_REPO_PORT = Symbol('BOOKING_REPO_PORT');
export const PAYMENT_GATEWAY_PORT = Symbol('PAYMENT_GATEWAY_PORT');

export interface BookingRecord {
  id: string;
  tenantId: string;
  amountIdr: bigint;
  status: 'PENDING_DP' | 'CONFIRMED';
  gatewayOrderId?: string;
}

export interface BookingRepositoryPort {
  save(booking: BookingRecord): Promise<void>;
  findById(id: string): Promise<BookingRecord | null>;
}

export interface PaymentGatewayPort {
  chargeDp(orderId: string, amountIdr: bigint): Promise<{ externalOrderId: string; rawGrossAmount: string }>;
}

export class InMemoryBookingRepository implements BookingRepositoryPort {
  private readonly store = new Map<string, BookingRecord>();

  async save(booking: BookingRecord): Promise<void> {
    this.store.set(booking.id, booking);
  }

  async findById(id: string): Promise<BookingRecord | null> {
    return this.store.get(id) ?? null;
  }
}

export class MidtransAclAdapter implements PaymentGatewayPort {
  static toGatewayAmount(amountIdr: bigint): string {
    return `${amountIdr.toString()}.00`;
  }

  static fromGatewayAmount(rawGrossAmount: string): bigint {
    const [whole] = rawGrossAmount.split('.');
    return BigInt(whole);
  }

  async chargeDp(orderId: string, amountIdr: bigint): Promise<{ externalOrderId: string; rawGrossAmount: string }> {
    const rawGrossAmount = MidtransAclAdapter.toGatewayAmount(amountIdr);
    return {
      externalOrderId: `INV-${orderId}-A1`,
      rawGrossAmount,
    };
  }
}
