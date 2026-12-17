import 'reflect-metadata';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { ServerlessBootstrapService } from '../src/serverless-bootstrap.service.js';

describe('WebhookFunctionController & Serverless (Modul 53)', () => {
  let app: INestApplication;
  let service: ServerlessBootstrapService;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
    service = moduleRef.get(ServerlessBootstrapService);
  });

  afterAll(async () => {
    await app.close();
  });

  it('menjalankan cold start sekali dan memakai ulang warm bootstrap', async () => {
    const first = await request(app.getHttpServer()).post('/serverless/webhook');
    const second = await request(app.getHttpServer()).post('/serverless/webhook');
    expect(first.status).toBe(201);
    expect(first.body).toEqual({ accepted: true, bootCount: 1, coldStart: true });
    expect(second.body).toEqual({ accepted: true, bootCount: 1, coldStart: false });
  });

  it('memetakan placement workload dan menjaga anggaran koneksi DB', async () => {
    const w = await request(app.getHttpServer()).get('/serverless/placement?kind=bullmq-worker');
    expect(w.body.target).toBe('cloud-run-worker-pool');

    expect(service.validateDbConnectionBudget(20, 2, 100)).toMatchObject({ worstCase: 40, safe: true });
    expect(() => service.validateDbConnectionBudget(80, 5, 100)).toThrow(/melebihi batas DB/);
  });
});
