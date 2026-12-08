// File: antrerapi-rest/src/smoke.ts
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { ServiceCatalogService } from './services/service-catalog.service.js';
import { toServiceV1, toServiceV2 } from './services/service.types.js';

async function runSmoke(): Promise<void> {
  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: false,
  });
  try {
    const catalog = app.get(ServiceCatalogService);
    const page1 = catalog.queryOffset({
      page: 1,
      size: 2,
      tenant: 'salon-melati',
      sort: 'price:asc',
    });
    const cursor1 = catalog.queryCursor({ size: 3 });

    const sampleV1 = toServiceV1(page1.items[0]);
    const sampleV2 = toServiceV2(cursor1.items[0]);

    if (
      sampleV1.priceIdr !== '85000' ||
      sampleV2.pricing.currency !== 'IDR' ||
      !cursor1.hasMore
    ) {
      throw new Error('Verifikasi smoke REST AntreRapi gagal.');
    }

    console.log('ESM_REST_SMOKE_OK');
  } finally {
    await app.close();
  }
}

void runSmoke();
