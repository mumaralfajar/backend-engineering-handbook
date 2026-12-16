import { Module } from '@nestjs/common';
import { BookingController } from './booking.controller.js';
import { BookingTransactionService } from './booking-transaction.service.js';

@Module({
  controllers: [BookingController],
  providers: [BookingTransactionService],
})
export class AppModule {}
