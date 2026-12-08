// File: antrerapi-anatomi/src/app.module.ts
import { Module } from '@nestjs/common';
import { CatalogModule } from './catalog/catalog.module.js';
import { HealthModule } from './health/health.module.js';

@Module({
  imports: [HealthModule, CatalogModule],
})
export class AppModule {}
