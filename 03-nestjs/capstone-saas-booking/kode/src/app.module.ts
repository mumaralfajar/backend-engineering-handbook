import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { JwtAuthGuard } from './jwt-auth.guard.js';
import { M2AsyncIntegrationService } from './m2-async-integration.service.js';
import { M2AuthAuthzService } from './m2-auth-authz.service.js';
import { M2_CLOCK } from './m2-clock.token.js';
import { M2Controller } from './m2.controller.js';
import { M2SecurityCacheService } from './m2-security-cache.service.js';
import { M3ArchitectureDddService } from './m3-architecture-ddd.service.js';
import { M3Controller } from './m3.controller.js';
import { M3MicroGqlPerfService } from './m3-micro-gql-perf.service.js';
import { M4Controller } from './m4.controller.js';
import { M4DevopsOpsService } from './m4-devops-ops.service.js';
import { M5Controller } from './m5.controller.js';
import { M5IntegrasiAiService } from './m5-integrasi-ai.service.js';
import { M5PlatformHardeningService } from './m5-platform-hardening.service.js';
import { SaasBookingController } from './saas-booking.controller.js';
import { SaasBookingService } from './saas-booking.service.js';

@Module({
  imports: [
    JwtModule.register({
      secret: process.env.JWT_SECRET ?? 'dev-only-antrerapi-capstone-jwt-32b!',
      signOptions: { expiresIn: '15m' },
    }),
  ],
  controllers: [SaasBookingController, M2Controller, M3Controller, M4Controller, M5Controller],
  providers: [
    JwtAuthGuard,
    SaasBookingService,
    M2AuthAuthzService,
    M2SecurityCacheService,
    M2AsyncIntegrationService,
    M3ArchitectureDddService,
    M3MicroGqlPerfService,
    M4DevopsOpsService,
    M5IntegrasiAiService,
    M5PlatformHardeningService,
    {
      provide: M2_CLOCK,
      useValue: () => new Date(),
    },
  ],
})
export class AppModule {}
