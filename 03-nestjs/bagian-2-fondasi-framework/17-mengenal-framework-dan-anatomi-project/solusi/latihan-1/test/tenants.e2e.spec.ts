import 'reflect-metadata';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { TenantsModule } from '../src/tenants.module.js';

describe('Latihan 1 · TenantsModule (Express 5)', () => {
  it('mengembalikan daftar tenant dan detail berdasarkan slug', async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [TenantsModule],
    }).compile();

    const app = moduleRef.createNestApplication();
    await app.init();

    const list = await request(app.getHttpServer()).get('/api/v1/tenants');
    expect(list.status).toBe(200);
    expect(list.body).toHaveLength(2);

    const detail = await request(app.getHttpServer()).get('/api/v1/tenants/studio-senja');
    expect(detail.status).toBe(200);
    expect(detail.body.timeZone).toBe('Asia/Makassar');

    const missing = await request(app.getHttpServer()).get('/api/v1/tenants/tidak-ada');
    expect(missing.status).toBe(404);

    await app.close();
  });
});
