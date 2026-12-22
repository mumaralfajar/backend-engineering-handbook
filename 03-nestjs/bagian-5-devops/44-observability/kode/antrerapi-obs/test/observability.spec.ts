import 'reflect-metadata';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import { AppModule } from '../src/app.module.js';
import { ObservabilityService } from '../src/observability.service.js';

describe('Modul 44 · Observability, Redaction, Prometheus & SLO', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('meneruskan trace_id, meredaksi PII, mengekspor /metrics, dan menghitung burn rate', async () => {
    const traceId = '4bf92f3577b34da6a3ce929d0e0e4736';
    const traceRes = await request(app.getHttpServer())
      .post('/v1/obs/bookings/trace')
      .set('traceparent', `00-${traceId}-00f067aa0ba902b7-01`)
      .send({ tenantSlug: 'salon-cantik', phone: '081234567890' })
      .expect(201);

    expect(traceRes.body.traceId).toBe(traceId);
    expect(traceRes.body.log.trace_id).toBe(traceId);
    expect(traceRes.body.log.context.phone).toBe('[REDACTED]');

    const obs = app.get(ObservabilityService);
    const spans = obs.getFinishedSpans();
    const bookingSpan = spans.find((s) => s.name === 'booking.trace');
    expect(bookingSpan).toBeDefined();
    expect(bookingSpan!.spanContext().traceId).toBe(traceId);
    expect(bookingSpan!.attributes['tenant.slug']).toBe('salon-cantik');
    expect(JSON.stringify(bookingSpan!.attributes)).not.toContain('081234567890');

    await request(app.getHttpServer()).get('/health/live').expect(200);
    await request(app.getHttpServer()).get('/health/ready').expect(200);

    const metricsRes = await request(app.getHttpServer()).get('/metrics').expect(200);
    expect(metricsRes.text).toContain('antrerapi_http_requests_total 1');

    const sloRes = await request(app.getHttpServer()).get('/v1/obs/slo-burn-rate?slo=99.5&errorRate=8').expect(200);
    expect(sloRes.body.alertFiring).toBe(true);
  });
});
