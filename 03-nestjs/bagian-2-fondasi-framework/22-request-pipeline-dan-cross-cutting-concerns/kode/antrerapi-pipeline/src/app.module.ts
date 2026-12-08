// File: antrerapi-pipeline/src/app.module.ts
import {
  type MiddlewareConsumer,
  Module,
  type NestModule,
  StandardSchemaValidationPipe,
} from '@nestjs/common';
import { APP_FILTER, APP_GUARD, APP_PIPE } from '@nestjs/core';
import { BookingNotifier, FAKE_SENDER, NOTIFICATION_SENDER } from './bookings/booking-notifier.js';
import { BookingService } from './bookings/booking.service.js';
import { BookingsController } from './bookings/bookings.controller.js';
import { CLOCK, SYSTEM_CLOCK } from './bookings/clock.js';
import { RequestContextMiddleware } from './context/request-context.middleware.js';
import { ProblemDetailsFilter } from './errors/problem-details.filter.js';
import { HealthController } from './http/health.controller.js';
import { requireJsonContentType } from './http/require-json.middleware.js';
import { LoggingModule } from './logging/logging.module.js';
import { FeatureGuard } from './tenancy/feature.guard.js';
import { TenantDirectory } from './tenancy/tenant-directory.js';
import { TenantResolutionMiddleware } from './tenancy/tenant-resolution.middleware.js';

@Module({
  imports: [LoggingModule],
  controllers: [BookingsController, HealthController],
  providers: [
    BookingService,
    BookingNotifier,
    { provide: NOTIFICATION_SENDER, useValue: FAKE_SENDER },
    TenantDirectory,
    { provide: CLOCK, useValue: SYSTEM_CLOCK },
    { provide: APP_GUARD, useClass: FeatureGuard },
    { provide: APP_PIPE, useValue: new StandardSchemaValidationPipe() },
    { provide: APP_FILTER, useClass: ProblemDetailsFilter },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    // Urutan apply menentukan urutan eksekusi. Awali '/' agar NestJS 12 mengenalinya sebagai wildcard.
    consumer.apply(RequestContextMiddleware).forRoutes('/{*splat}');
    consumer
      .apply(requireJsonContentType, TenantResolutionMiddleware)
      .forRoutes(BookingsController);
  }
}
