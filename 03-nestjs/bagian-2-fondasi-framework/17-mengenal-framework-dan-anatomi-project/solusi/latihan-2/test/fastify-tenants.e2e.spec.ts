import 'reflect-metadata';
import { Test } from '@nestjs/testing';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import { describe, expect, it } from 'vitest';
import { FastifyTenantsModule } from '../src/fastify-tenants.module.js';

describe('Latihan 2 · FastifyAdapter (Fastify 5)', () => {
  it('merender respons JSON identik melalui app.inject Fastify', async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [FastifyTenantsModule],
    }).compile();

    const app = moduleRef.createNestApplication<NestFastifyApplication>(new FastifyAdapter());
    await app.init();
    await app.getHttpAdapter().getInstance().ready();

    const listRes = await app.inject({ method: 'GET', url: '/api/v1/tenants' });
    expect(listRes.statusCode).toBe(200);
    expect(listRes.json()).toHaveLength(2);

    const detailRes = await app.inject({ method: 'GET', url: '/api/v1/tenants/salon-melati' });
    expect(detailRes.statusCode).toBe(200);
    expect(detailRes.json().timeZone).toBe('Asia/Jakarta');

    const missRes = await app.inject({ method: 'GET', url: '/api/v1/tenants/asing' });
    expect(missRes.statusCode).toBe(404);

    await app.close();
  });
});
