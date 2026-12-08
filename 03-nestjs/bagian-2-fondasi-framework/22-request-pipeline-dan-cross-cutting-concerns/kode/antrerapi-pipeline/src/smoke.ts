// File: antrerapi-pipeline/src/smoke.ts
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { configureApp } from './http/configure-app.js';

// Menjalankan hasil build di port acak; log Pino-nya diperiksa oleh uji.ps1.
async function runSmoke(): Promise<void> {
  const app = await NestFactory.create(AppModule, { bufferLogs: true });
  configureApp(app);
  await app.listen(0, '127.0.0.1');

  try {
    const response = await fetch(`${await app.getUrl()}/bookings`, {
      headers: { 'X-Tenant': 'salon-melati', 'X-Request-Id': 'smoke-request-0001' },
    });
    if (response.status !== 200 || response.headers.get('x-request-id') !== 'smoke-request-0001') {
      throw new Error(`Smoke gagal: status ${response.status}`);
    }
    console.log('ESM_PIPELINE_SMOKE_OK');
  } finally {
    await app.close();
  }
}

void runSmoke();
