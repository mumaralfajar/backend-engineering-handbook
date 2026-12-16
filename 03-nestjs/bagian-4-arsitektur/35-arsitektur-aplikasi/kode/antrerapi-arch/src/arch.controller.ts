import { Body, Controller, Inject, Post } from '@nestjs/common';
import {
  BOOKING_REPO_PORT,
  PAYMENT_GATEWAY_PORT,
  type BookingRepositoryPort,
  type PaymentGatewayPort,
} from './booking.ports.js';
import { CreateBookingUseCase } from './booking.usecase.js';

@Controller('v1/arch')
export class ArchController {
  private readonly useCase: CreateBookingUseCase;

  constructor(
    @Inject(BOOKING_REPO_PORT) repo: BookingRepositoryPort,
    @Inject(PAYMENT_GATEWAY_PORT) gateway: PaymentGatewayPort,
  ) {
    this.useCase = new CreateBookingUseCase(repo, gateway);
  }

  @Post('bookings')
  async create(@Body() body: { id: string; tenantId: string; amountIdr: number }) {
    return this.useCase.execute({
      id: body.id,
      tenantId: body.tenantId,
      amountIdr: BigInt(body.amountIdr),
    });
  }
}
