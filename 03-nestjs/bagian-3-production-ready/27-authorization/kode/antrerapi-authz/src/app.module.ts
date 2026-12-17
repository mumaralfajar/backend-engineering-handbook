import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { AbilityFactory } from './ability.factory.js';
import { BookingController } from './booking.controller.js';
import { JwtAuthGuard, RolesGuard } from './roles.guard.js';

@Module({
  imports: [
    JwtModule.register({
      secret: process.env.JWT_SECRET ?? 'dev-only-antrerapi-authz-secret-32b!',
      signOptions: { expiresIn: '15m' },
    }),
  ],
  controllers: [BookingController],
  providers: [AbilityFactory, JwtAuthGuard, RolesGuard],
})
export class AppModule {}
