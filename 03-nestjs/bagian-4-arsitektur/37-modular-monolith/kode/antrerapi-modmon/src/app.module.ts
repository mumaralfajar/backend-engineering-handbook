import { Module } from '@nestjs/common';
import { BillingPublicApi } from './modules/billing/index.js';
import { BookingFacade } from './modules/booking/index.js';

@Module({
  providers: [BillingPublicApi, BookingFacade],
  exports: [BookingFacade],
})
export class AppModule {}
