import 'reflect-metadata';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import { AppModule } from '../src/app.module.js';

describe('Modul 42 · Containerization & Health Check', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('memverifikasi Dockerfile multi-stage non-root, .dockerignore, dan health endpoints', async () => {
    const live = await request(app.getHttpServer()).get('/health/live').expect(200);
    expect(live.body.status).toBe('ok');

    const ready = await request(app.getHttpServer()).get('/health/ready').expect(200);
    expect(ready.body.status).toBe('ready');

    const audit = await request(app.getHttpServer()).get('/v1/docker/audit').expect(200);
    expect(audit.body.compliant).toBe(true);
    expect(audit.body.multiStage).toBe(true);
    expect(audit.body.nonRootUser).toBe(true);
  });
});
