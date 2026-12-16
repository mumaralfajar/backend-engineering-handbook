import { Module } from '@nestjs/common';
import { AvailabilityController } from './availability.controller.js';
import { AvailabilityService, SLOT_LOADER } from './availability.service.js';
import { CACHE_CLOCK, InMemoryTtlCacheStore } from './cache.store.js';

@Module({
  controllers: [AvailabilityController],
  providers: [
    InMemoryTtlCacheStore,
    AvailabilityService,
    {
      provide: CACHE_CLOCK,
      useValue: () => new Date(),
    },
    {
      provide: SLOT_LOADER,
      useValue: async (tenantId: string) =>
        tenantId === 'barber-jaya' ? ['09:00', '10:00'] : ['10:00', '11:00', '13:00'],
    },
  ],
})
export class AppModule {}
