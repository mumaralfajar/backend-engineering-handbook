// File: antrerapi-validation/test/openapi.e2e.spec.ts
import 'reflect-metadata';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { setupOpenApi } from '../src/swagger/openapi.setup.js';

describe('@nestjs/swagger OpenAPI Spec & UI Setup', () => {
  it('menerbitkan dokumen /docs-json lengkap dengan endpoint Zod dan legacy DTO', async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    const app = moduleRef.createNestApplication();
    setupOpenApi(app);
    await app.init();

    try {
      const specRes = await request(app.getHttpServer()).get('/docs-json');
      expect(specRes.status).toBe(200);
      expect(specRes.body.info.title).toBe(
        'PT AntreRapi Nusantara — Validation & Booking API',
      );
      expect(specRes.body.paths['/bookings']).toBeDefined();
      expect(specRes.body.paths['/legacy/coupons']).toBeDefined();
      expect(specRes.body.components.schemas.LegacyCouponDto).toBeDefined();
    } finally {
      await app.close();
    }
  });
});
