// File: antrerapi-config/test/config.e2e.spec.ts
import 'reflect-metadata';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { bookingConfig } from '../src/config/booking.config.js';
import { CLOCK_TOKEN } from '../src/pricing/pricing.service.js';

describe('AntreRapi Config HTTP & Override Namespace (E2E)', () => {
  it('menyembunyikan secret di /summary dan menghitung bigint di /quote', async () => {
    const prevSecret = process.env['ANTRERAPI_WEBHOOK_SECRET'];
    const injectedSecret = 'e2e-webhook-secret-must-never-leak';
    process.env['ANTRERAPI_WEBHOOK_SECRET'] = injectedSecret;

    try {
      const { AppModule } = await import('../src/app.module.js');
      const moduleRef = await Test.createTestingModule({
        imports: [AppModule],
      })
        .overrideProvider(bookingConfig.KEY)
        .useValue({
          environment: 'test',
          defaultTenantSlug: 'studio-senja',
          platformFeePct: 10n,
          minBookingIdr: 50000n,
        })
        .overrideProvider(CLOCK_TOKEN)
        .useValue({ now: () => new Date('2026-12-08T11:00:00.000Z') })
        .compile();

      const app = moduleRef.createNestApplication();
      await app.init();

      const server = app.getHttpServer();

      const summaryRes = await request(server)
        .get('/api/v1/config/summary')
        .expect(200);

      expect(summaryRes.text).not.toContain(injectedSecret);
      expect(summaryRes.body).toEqual({
        environment: 'test',
        defaultTenantSlug: 'studio-senja',
        port: 3019,
        platformFeePct: '10',
        minBookingIdr: '50000',
        publicOrigin: 'http://localhost:3019',
        webhookSecretConfigured: true,
      });

      const quoteRes = await request(server)
        .get('/api/v1/config/quote?tenant=salon-melati&basePriceIdr=200000')
        .expect(200);

      expect(quoteRes.body).toEqual({
        tenantSlug: 'salon-melati',
        timeZone: 'Asia/Jakarta',
        basePriceIdr: '200000',
        feeIdr: '20000',
        totalPriceIdr: '220000',
        quotedAtUtc: '2026-12-08T11:00:00.000Z',
      });

      await app.close();
    } finally {
      if (prevSecret === undefined) delete process.env['ANTRERAPI_WEBHOOK_SECRET'];
      else process.env['ANTRERAPI_WEBHOOK_SECRET'] = prevSecret;
    }
  });
});
