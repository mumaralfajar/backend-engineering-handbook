import 'reflect-metadata';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import { AppModule } from '../src/app.module.js';

describe('Capstone SaaS Booking · Milestone M4 (DevOps & Operasi)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('memverifikasi Dockerfile, Helm API+Worker, Terraform Cloud Run, dan runbook M4', async () => {
    const res = await request(app.getHttpServer()).get('/v1/m4/ops/verify-artifacts').expect(200);
    expect(res.body.filesExist).toBe(true);
    expect(res.body.dockerMultiStageNonRoot).toBe(true);
    expect(res.body.helmSplitsApiAndWorker).toBe(true);
    expect(res.body.terraformHasCloudRunAndSecretManager).toBe(true);
  });

  it('menyediakan healthcheck, Prometheus metrics, OpenTelemetry trace, expand/contract, rollback, dan BR-40', async () => {
    await request(app.getHttpServer()).get('/v1/m4/health/live').expect(200);
    await request(app.getHttpServer()).get('/v1/m4/health/ready').expect(200);

    const traceId = '0af7651916cd43dd8448eb211c80319c';
    const trace = await request(app.getHttpServer())
      .post('/v1/m4/trace/booking-flow')
      .set('traceparent', `00-${traceId}-b7ad6b7169203331-01`)
      .send({ bookingId: 'BK-M4-01' })
      .expect(201);
    expect(trace.body.trace_id).toBe(traceId);
    expect(trace.body.hops).toContain('notification-service');

    const metrics = await request(app.getHttpServer()).get('/v1/m4/metrics').expect(200);
    expect(metrics.text).toContain('antrerapi_http_requests_total 1');

    const safeMig = await request(app.getHttpServer())
      .post('/v1/m4/ops/migrations/check')
      .send({ sql: 'ALTER TABLE bookings ADD COLUMN notes TEXT NULL;' })
      .expect(201);
    expect(safeMig.body.safe).toBe(true);

    const unsafeMig = await request(app.getHttpServer())
      .post('/v1/m4/ops/migrations/check')
      .send({ sql: 'ALTER TABLE bookings DROP COLUMN notes;' })
      .expect(201);
    expect(unsafeMig.body.safe).toBe(false);

    const rb = await request(app.getHttpServer()).post('/v1/m4/ops/rollback').expect(201);
    expect(rb.body.activeRevision).toBe('antrerapi-api-0001');

    const masked = await request(app.getHttpServer())
      .get('/v1/m4/ops/secrets/mask?value=secret_gateway_7890')
      .expect(200);
    expect(masked.body.masked).toBe('***************7890');
  });
});
