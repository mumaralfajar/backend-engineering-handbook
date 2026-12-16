import { Module } from '@nestjs/common';
import { AbilityFactory } from './ability.factory.js';
import { BookingController } from './booking.controller.js';
import { RolesGuard } from './roles.guard.js';

@Module({
  controllers: [BookingController],
  providers: [AbilityFactory, RolesGuard],
})
export class AppModule {}
