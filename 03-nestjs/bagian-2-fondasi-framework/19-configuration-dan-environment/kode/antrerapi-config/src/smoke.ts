// File: antrerapi-config/src/smoke.ts
import 'reflect-metadata';
import assert from 'node:assert/strict';
import { NestFactory } from '@nestjs/core';
import { PricingService } from './pricing/pricing.service.js';

async function verifyConfigSmoke(): Promise<void> {
  const prevSecret = process.env['ANTRERAPI_WEBHOOK_SECRET'];
  process.env['ANTRERAPI_WEBHOOK_SECRET'] ??= 'smoke-test-secret-minimum-16-chars';

  try {
    const { AppModule } = await import('./app.module.js');
    const app = await NestFactory.createApplicationContext(AppModule, {
      logger: false,
    });

    const pricing = app.get(PricingService);
    const summary = pricing.getSafeSummary();
    assert.equal(summary.webhookSecretConfigured, true);

    const quote = pricing.calculateQuote('studio-senja', 200000n);
    assert.equal(quote.totalPriceIdr, '210000');

    await app.close();
    console.log('ESM_CONFIG_SMOKE_OK');
  } finally {
    if (prevSecret === undefined) {
      delete process.env['ANTRERAPI_WEBHOOK_SECRET'];
    } else {
      process.env['ANTRERAPI_WEBHOOK_SECRET'] = prevSecret;
    }
  }
}

await verifyConfigSmoke();
