import 'reflect-metadata';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { NodeInternalsService } from '../src/node-internals.service.js';

describe('InternalsController & Node.js Internals (Modul 51)', () => {
  let app: INestApplication;
  let service: NodeInternalsService;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
    service = moduleRef.get(NodeInternalsService);
  });

  afterAll(async () => {
    await app.close();
  });

  it('mengalirkan ekspor CSV dengan backpressure via pipeline dan mengembalikan diagnostics', async () => {
    const res = await request(app.getHttpServer()).get('/internals/export-csv?rows=250');
    expect(res.status).toBe(200);
    expect(res.body.totalRows).toBe(250);
    expect(res.body.bytesWritten).toBeGreaterThan(2500);

    const diag = await request(app.getHttpServer()).get('/internals/diagnostics');
    expect(diag.status).toBe(200);
    expect(diag.body.rssBytes).toBeGreaterThan(0);
  });

  it('menjaga ukuran BoundedTenantCache agar tidak terjadi memory leak', () => {
    service.putBoundedCache('k1', 'v1');
    service.putBoundedCache('k2', 'v2');
    service.putBoundedCache('k3', 'v3');
    service.putBoundedCache('k4', 'v4');
    expect(service.getBoundedCacheSnapshot()).toEqual(['k2', 'k3', 'k4']);
  });
});
