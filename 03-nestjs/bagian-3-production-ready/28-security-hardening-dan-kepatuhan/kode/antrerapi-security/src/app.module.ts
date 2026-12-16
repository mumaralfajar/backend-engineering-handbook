import { type MiddlewareConsumer, Module, type NestModule } from '@nestjs/common';
import { AuditTrailService } from './audit-trail.service.js';
import { PrivacyService } from './privacy.service.js';
import { RateLimitGuard } from './rate-limit.guard.js';
import { RateLimiterService, SECURITY_CLOCK } from './rate-limiter.service.js';
import { SecurityController } from './security.controller.js';
import { SecurityHeadersMiddleware } from './security-headers.middleware.js';

@Module({
  controllers: [SecurityController],
  providers: [
    RateLimiterService,
    RateLimitGuard,
    AuditTrailService,
    PrivacyService,
    {
      provide: SECURITY_CLOCK,
      useValue: () => new Date(),
    },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(SecurityHeadersMiddleware).forRoutes('*');
  }
}
