// File: antrerapi-validation/src/app.module.ts
import { Module } from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import { BookingService } from './bookings/booking.service.js';
import { BookingsController } from './bookings/bookings.controller.js';
import {
  CLOCK_TOKEN,
  ProblemDetailsExceptionFilter,
  SYSTEM_CLOCK,
} from './errors/problem-details.filter.js';
import { LegacyCouponsController } from './legacy/legacy-coupons.controller.js';

@Module({
  controllers: [BookingsController, LegacyCouponsController],
  providers: [
    { provide: CLOCK_TOKEN, useValue: SYSTEM_CLOCK },
    { provide: APP_FILTER, useClass: ProblemDetailsExceptionFilter },
    BookingService,
  ],
  exports: [BookingService],
})
export class AppModule {}
