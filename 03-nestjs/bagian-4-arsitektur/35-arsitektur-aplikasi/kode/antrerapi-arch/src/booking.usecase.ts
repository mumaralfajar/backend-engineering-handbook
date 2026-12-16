import type { BookingRecord, BookingRepositoryPort, PaymentGatewayPort } from './booking.ports.js';

export class CreateBookingUseCase {
  private readonly repo: BookingRepositoryPort;
  private readonly gateway: PaymentGatewayPort;

  constructor(repo: BookingRepositoryPort, gateway: PaymentGatewayPort) {
    this.repo = repo;
    this.gateway = gateway;
  }

  async execute(input: { id: string; tenantId: string; amountIdr: bigint }): Promise<{
    bookingId: string;
    status: string;
    externalOrderId: string;
    rawGrossAmount: string;
  }> {
    const record: BookingRecord = {
      id: input.id,
      tenantId: input.tenantId,
      amountIdr: input.amountIdr,
      status: 'PENDING_DP',
    };
    const charge = await this.gateway.chargeDp(input.id, input.amountIdr);
    await this.repo.save({ ...record, gatewayOrderId: charge.externalOrderId });
    return {
      bookingId: input.id,
      status: record.status,
      externalOrderId: charge.externalOrderId,
      rawGrossAmount: charge.rawGrossAmount,
    };
  }
}
