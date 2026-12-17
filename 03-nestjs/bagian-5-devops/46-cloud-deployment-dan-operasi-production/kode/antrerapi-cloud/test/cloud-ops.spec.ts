import 'reflect-metadata';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import { AppModule } from '../src/app.module.js';

describe('Modul 46 · Cloud Ops, Expand/Contract, Rollback & BR-40', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('memvalidasi migrasi expand/contract, rollback Cloud Run, feature flag, dan masking BR-40', async () => {
    const safeSql = await request(app.getHttpServer())
      .post('/v1/cloud/migrations/validate')
      .send({ sql: 'ALTER TABLE bookings ADD COLUMN display_name TEXT NULL;' })
      .expect(201);
    expect(safeSql.body.safe).toBe(true);

    const dropSql = await request(app.getHttpServer())
      .post('/v1/cloud/migrations/validate')
      .send({ sql: 'ALTER TABLE bookings DROP COLUMN legacy_name;' })
      .expect(201);
    expect(dropSql.body.safe).toBe(false);

    const rb = await request(app.getHttpServer()).post('/v1/cloud/rollback').expect(201);
    expect(rb.body.activeRevision).toBe('antrerapi-api-0001');

    await request(app.getHttpServer())
      .post('/v1/cloud/flags')
      .send({ tenantSlug: 'salon-cantik', flag: 'whatsapp-bot', enabled: true })
      .expect(201);

    const flag = await request(app.getHttpServer()).get('/v1/cloud/flags/salon-cantik/whatsapp-bot').expect(200);
    expect(flag.body.enabled).toBe(true);

    const masked = await request(app.getHttpServer()).get('/v1/cloud/secrets/mask?value=sk_live_987654321').expect(200);
    expect(masked.body.masked).toBe('*************4321');
  });
});
