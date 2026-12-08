// File: antrerapi-rest/test/versioning-modes.e2e.spec.ts
import 'reflect-metadata';
import { VersioningType } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';

describe('Versioning Header & Media Type NestJS', () => {
  it('merutekan versi v1 dan v2 berdasarkan header X-Api-Version', async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    const app = moduleRef.createNestApplication();
    app.enableVersioning({
      type: VersioningType.HEADER,
      header: 'X-Api-Version',
    });
    await app.init();

    try {
      const v1 = await request(app.getHttpServer())
        .get('/services/svc-004')
        .set('X-Api-Version', '1');
      const v2 = await request(app.getHttpServer())
        .get('/services/svc-004')
        .set('X-Api-Version', '2');

      expect(v1.status).toBe(200);
      expect(v1.body.priceIdr).toBe('95000');

      expect(v2.status).toBe(200);
      expect(v2.body.pricing).toEqual({
        amountIdr: '95000',
        currency: 'IDR',
      });
    } finally {
      await app.close();
    }
  });

  it('merutekan versi v1 dan v2 berdasarkan media type Accept', async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    const app = moduleRef.createNestApplication();
    app.enableVersioning({
      type: VersioningType.MEDIA_TYPE,
      key: 'v=',
    });
    await app.init();

    try {
      const v1 = await request(app.getHttpServer())
        .get('/services/svc-005')
        .set('Accept', 'application/json;v=1');
      const v2 = await request(app.getHttpServer())
        .get('/services/svc-005')
        .set('Accept', 'application/json;v=2');

      expect(v1.status).toBe(200);
      expect(v1.body.priceIdr).toBe('225000');

      expect(v2.status).toBe(200);
      expect(v2.body.pricing).toEqual({
        amountIdr: '225000',
        currency: 'IDR',
      });
    } finally {
      await app.close();
    }
  });
});
