// File: antrerapi-rest/test/rest-api.e2e.spec.ts
import 'reflect-metadata';
import { type INestApplication, VersioningType } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';
import {
  CLOCK_TOKEN,
  type Clock,
} from '../src/services/service-catalog.service.js';

describe('ServicesController REST API (URI Versioning)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const fixedClock: Clock = {
      nowIso: () => '2026-03-01T08:00:00.000Z',
    };

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(CLOCK_TOKEN)
      .useValue(fixedClock)
      .compile();

    app = moduleRef.createNestApplication();
    app.enableVersioning({
      type: VersioningType.URI,
      defaultVersion: '1',
    });
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('melayani rute VERSION_NEUTRAL tanpa prefix versi', async () => {
    const response = await request(app.getHttpServer()).get('/services/ping');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      status: 'ok',
      service: 'antrerapi-catalog',
    });
  });

  it('memisahkan shape DTO v1 dan v2 tanpa membocorkan internalMarginBps', async () => {
    const v1Response = await request(app.getHttpServer()).get(
      '/v1/services/svc-001',
    );
    const v2Response = await request(app.getHttpServer()).get(
      '/v2/services/svc-001',
    );

    expect(v1Response.status).toBe(200);
    expect(v1Response.body.priceIdr).toBe('85000');
    expect(v1Response.body.internalMarginBps).toBeUndefined();

    expect(v2Response.status).toBe(200);
    expect(v2Response.body.pricing).toEqual({
      amountIdr: '85000',
      currency: 'IDR',
    });
    expect(v2Response.body.internalMarginBps).toBeUndefined();
  });

  it('memfilter, mengurutkan dengan allow-list, dan menolak sort ilegal', async () => {
    const validResponse = await request(app.getHttpServer()).get(
      '/v1/services?tenant=salon-melati&category=hair&sort=price:desc&page=1&size=2',
    );

    expect(validResponse.status).toBe(200);
    expect(validResponse.body.totalItems).toBe(3);
    expect(validResponse.body.items[0].priceIdr).toBe('350000');
    expect(validResponse.body.items[1].priceIdr).toBe('190000');

    const illegalSort = await request(app.getHttpServer()).get(
      '/v1/services?sort=internalMarginBps:desc',
    );

    expect(illegalSort.status).toBe(400);
  });

  it('menjalankan cursor pagination keyset lintas dua halaman', async () => {
    const page1 = await request(app.getHttpServer()).get(
      '/v1/services/cursor?tenant=salon-melati&size=3',
    );

    expect(page1.status).toBe(200);
    expect(page1.body.items.map((item: { id: string }) => item.id)).toEqual([
      'svc-001',
      'svc-002',
      'svc-003',
    ]);
    expect(page1.body.hasMore).toBe(true);
    expect(typeof page1.body.nextCursor).toBe('string');

    const page2 = await request(app.getHttpServer()).get(
      `/v1/services/cursor?tenant=salon-melati&size=3&after=${page1.body.nextCursor}`,
    );

    expect(page2.status).toBe(200);
    expect(page2.body.items.map((item: { id: string }) => item.id)).toEqual([
      'svc-006',
      'svc-008',
    ]);
    expect(page2.body.hasMore).toBe(false);
    expect(page2.body.nextCursor).toBeNull();
  });

  it('mengembalikan 201 Created, header Location, dan mengabaikan mass assignment field internal', async () => {
    const createResponse = await request(app.getHttpServer())
      .post('/v1/services')
      .send({
        tenant: 'studio-senja',
        code: 'mask-gold',
        name: 'Masker Emas 24K',
        category: 'spa',
        durationMinutes: 60,
        priceIdr: '310000',
        internalMarginBps: 9999,
      });

    expect(createResponse.status).toBe(201);
    expect(createResponse.headers['location']).toBe('/v1/services/svc-009');
    expect(createResponse.headers['x-service-catalog']).toBe('AntreRapi');
    expect(createResponse.body.timeZone).toBe('Asia/Makassar');
    expect(createResponse.body.createdAtUtc).toBe('2026-03-01T08:00:00.000Z');
    expect(createResponse.body.internalMarginBps).toBeUndefined();
  });
});
