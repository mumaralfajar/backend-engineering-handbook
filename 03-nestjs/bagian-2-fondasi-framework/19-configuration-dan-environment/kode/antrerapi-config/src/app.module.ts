// File: antrerapi-config/src/app.module.ts
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { bookingConfig } from './config/booking.config.js';
import { validateEnv } from './config/env.schema.js';
import { securityConfig } from './config/security.config.js';
import { ConfigController } from './pricing/config.controller.js';
import { CLOCK_TOKEN, PricingService, type Clock } from './pricing/pricing.service.js';

const systemClock: Clock = {
  now: () => new Date(),
};

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      cache: true,
      ignoreEnvFile: process.env['NODE_ENV'] === 'production',
      envFilePath: [`.env.${process.env['NODE_ENV'] ?? 'development'}.local`, '.env'],
      validate: validateEnv,
      load: [bookingConfig, securityConfig],
    }),
  ],
  controllers: [ConfigController],
  providers: [
    {
      provide: CLOCK_TOKEN,
      useValue: systemClock,
    },
    PricingService,
  ],
})
export class AppModule {}
