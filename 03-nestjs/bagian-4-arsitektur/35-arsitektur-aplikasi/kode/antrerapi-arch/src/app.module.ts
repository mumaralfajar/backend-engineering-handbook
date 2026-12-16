import { Module } from '@nestjs/common';
import { ArchController } from './arch.controller.js';
import {
  BOOKING_REPO_PORT,
  InMemoryBookingRepository,
  MidtransAclAdapter,
  PAYMENT_GATEWAY_PORT,
} from './booking.ports.js';

@Module({
  controllers: [ArchController],
  providers: [
    { provide: BOOKING_REPO_PORT, useClass: InMemoryBookingRepository },
    { provide: PAYMENT_GATEWAY_PORT, useClass: MidtransAclAdapter },
  ],
})
export class AppModule {}
