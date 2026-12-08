// File: antrerapi-rest/src/app.module.ts
import { Module } from '@nestjs/common';
import {
  CLOCK_TOKEN,
  SYSTEM_CLOCK,
  ServiceCatalogService,
} from './services/service-catalog.service.js';
import { ServicesController } from './services/services.controller.js';

@Module({
  controllers: [ServicesController],
  providers: [
    { provide: CLOCK_TOKEN, useValue: SYSTEM_CLOCK },
    ServiceCatalogService,
  ],
  exports: [ServiceCatalogService],
})
export class AppModule {}
