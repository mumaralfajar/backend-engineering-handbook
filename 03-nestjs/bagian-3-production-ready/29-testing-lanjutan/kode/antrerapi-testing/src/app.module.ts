import { Module } from '@nestjs/common';
import { BookingController } from './booking.controller.js';
import { BookingService } from './booking.service.js';
import { BookingStore } from './booking.store.js';
import { CLOCK } from './clock.token.js';

@Module({
  controllers: [BookingController],
  providers: [
    BookingStore,
    BookingService,
    {
      provide: CLOCK,
      useValue: () => new Date(),
    },
  ],
})
export class AppModule {}
