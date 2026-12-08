import 'reflect-metadata';
import { VersioningType } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { VersionedPricingController } from '../src/versioned-pricing.controller.js';

describe('Latihan 4 · Multi-strategy Versioning', () => {
  it('mendukung HEADER versioning dan VERSION_NEUTRAL pada controller yang sama', async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [VersionedPricingController],
    }).compile();

    const app = moduleRef.createNestApplication();
    app.enableVersioning({
      type: VersioningType.HEADER,
      header: 'X-Api-Version',
    });
    await app.init();

    try {
      const health = await request(app.getHttpServer()).get('/pricing/health');
      expect(health.status).toBe(200);
      expect(health.body).toEqual({ ok: true });

      const v2 = await request(app.getHttpServer())
        .get('/pricing/CUT-BASIC')
        .set('X-Api-Version', '2');
      expect(v2.status).toBe(200);
      expect(v2.body.pricing.currency).toBe('IDR');
    } finally {
      await app.close();
    }
  });

  it('mendukung MEDIA_TYPE versioning tanpa mengubah kode controller', async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [VersionedPricingController],
    }).compile();

    const app = moduleRef.createNestApplication();
    app.enableVersioning({
      type: VersioningType.MEDIA_TYPE,
      key: 'v=',
    });
    await app.init();

    try {
      const v1 = await request(app.getHttpServer())
        .get('/pricing/CUT-BASIC')
        .set('Accept', 'application/vnd.antrerapi+json;v=1');
      expect(v1.status).toBe(200);
      expect(v1.body.priceIdr).toBe('150000');
    } finally {
      await app.close();
    }
  });
});
