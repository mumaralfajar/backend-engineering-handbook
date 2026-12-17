import { type MiddlewareConsumer, Module, type NestModule } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { AuditTrailService } from './audit-trail.service.js';
import { JwtAuthGuard } from './jwt-auth.guard.js';
import { PrivacyService } from './privacy.service.js';
import { RateLimitGuard } from './rate-limit.guard.js';
import { RateLimiterService, SECURITY_CLOCK } from './rate-limiter.service.js';
import { SecurityController } from './security.controller.js';
import { SecurityHeadersMiddleware } from './security-headers.middleware.js';

@Module({
  imports: [
    JwtModule.register({
      secret: process.env.JWT_SECRET ?? 'dev-only-antrerapi-security-secret-32b!',
      signOptions: { expiresIn: '15m' },
    }),
  ],
  controllers: [SecurityController],
  providers: [
    JwtAuthGuard,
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
