import { Module } from '@nestjs/common';
import { SaasBookingController } from './saas-booking.controller.js';
import { SaasBookingService } from './saas-booking.service.js';

@Module({
  controllers: [SaasBookingController],
  providers: [SaasBookingService],
})
export class AppModule {}
