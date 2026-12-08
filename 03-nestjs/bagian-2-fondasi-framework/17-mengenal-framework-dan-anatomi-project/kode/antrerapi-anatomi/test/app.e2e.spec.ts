// File: antrerapi-anatomi/test/app.e2e.spec.ts
import 'reflect-metadata';
import { Test } from '@nestjs/testing';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';

describe('AppModule across Express 5 & Fastify 5 adapters', () => {
  it('berjalan normal pada platform default Express 5', async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    const app = moduleRef.createNestApplication();
    await app.init();

    const health = await request(app.getHttpServer()).get('/api/v1/health');
    expect(health.status).toBe(200);
    expect(health.body).toEqual({
      status: 'ok',
      product: 'AntreRapi',
      company: 'PT Antre Rapi Nusantara',
    });

    const services = await request(app.getHttpServer()).get('/api/v1/services');
    expect(services.status).toBe(200);
    expect(services.body).toHaveLength(2);
    expect(services.body[0].priceIdr).toBe('85000');

    const notFound = await request(app.getHttpServer()).get('/api/v1/services/invalid');
    expect(notFound.status).toBe(404);

    await app.close();
  });

  it('berjalan identik di atas FastifyAdapter (Fastify 5)', async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    const app = moduleRef.createNestApplication<NestFastifyApplication>(new FastifyAdapter());
    await app.init();
    await app.getHttpAdapter().getInstance().ready();

    const healthRes = await app.inject({
      method: 'GET',
      url: '/api/v1/health',
    });
    expect(healthRes.statusCode).toBe(200);
    expect(healthRes.json()).toEqual({
      status: 'ok',
      product: 'AntreRapi',
      company: 'PT Antre Rapi Nusantara',
    });

    const detailRes = await app.inject({
      method: 'GET',
      url: '/api/v1/services/srv-potong-cuci',
    });
    expect(detailRes.statusCode).toBe(200);
    expect(detailRes.json().priceIdr).toBe('85000');

    await app.close();
  });
});
