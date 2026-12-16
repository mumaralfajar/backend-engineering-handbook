import { Module } from '@nestjs/common';
import { M2AsyncIntegrationService } from './m2-async-integration.service.js';
import { M2AuthAuthzService } from './m2-auth-authz.service.js';
import { M2_CLOCK } from './m2-clock.token.js';
import { M2Controller } from './m2.controller.js';
import { M2SecurityCacheService } from './m2-security-cache.service.js';
import { SaasBookingController } from './saas-booking.controller.js';
import { SaasBookingService } from './saas-booking.service.js';

@Module({
  controllers: [SaasBookingController, M2Controller],
  providers: [
    SaasBookingService,
    M2AuthAuthzService,
    M2SecurityCacheService,
    M2AsyncIntegrationService,
    {
      provide: M2_CLOCK,
      useValue: () => new Date(),
    },
  ],
})
export class AppModule {}
