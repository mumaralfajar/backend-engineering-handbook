// File: antrerapi-anatomi/src/smoke.ts
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { CatalogService } from './catalog/catalog.service.js';

async function verifyCompiledEsm(): Promise<void> {
  const app = await NestFactory.create(AppModule, { logger: false });
  await app.init();
  const catalog = app.get(CatalogService);
  const items = catalog.listAll();
  if (items.length !== 2 || items[0]?.priceIdr !== '85000') {
    throw new Error(`Smoke check gagal: ${JSON.stringify(items)}`);
  }
  await app.close();
  console.log(`ESM_SMOKE_OK | services=${items.length} | firstPrice=${items[0].priceIdr}`);
}

await verifyCompiledEsm();
