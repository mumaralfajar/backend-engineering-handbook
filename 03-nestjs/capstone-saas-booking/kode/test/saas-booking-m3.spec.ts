import 'reflect-metadata';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { M3ArchitectureDddService, M3Money } from '../src/m3-architecture-ddd.service.js';
import { M3MicroGqlPerfService } from '../src/m3-micro-gql-perf.service.js';

describe('Capstone SaaS Booking · Milestone M3 (Arsitektur)', () => {
  it('menegakkan Aggregate BR-13, ACL BR-30, batas modular, dan CQRS Read Model', async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    const app = moduleRef.createNestApplication();
    await app.init();

    const arch = moduleRef.get(M3ArchitectureDddService);
    expect(M3Money.idr(56000n).toMidtransString()).toBe('56000.00');
    expect(arch.checkModularBoundary("import { BillingPublicApi } from '../billing/index.js';")).toBe(true);
    expect(arch.checkModularBoundary("import { InternalStore } from '../billing/internal/store.js';")).toBe(false);

    const now = '2026-12-19T12:00:00Z';
    await request(app.getHttpServer())
      .post('/v1/m3/aggregates/bookings/bk-m3-1/reschedule')
      .send({ startsAt: '2026-12-21T09:00:00Z', endsAt: '2026-12-21T10:00:00Z', now })
      .expect(201);
    await request(app.getHttpServer())
      .post('/v1/m3/aggregates/bookings/bk-m3-1/reschedule')
      .send({ startsAt: '2026-12-22T09:00:00Z', endsAt: '2026-12-22T10:00:00Z', now })
      .expect(201);
    await request(app.getHttpServer())
      .post('/v1/m3/aggregates/bookings/bk-m3-1/reschedule')
      .send({ startsAt: '2026-12-23T09:00:00Z', endsAt: '2026-12-23T10:00:00Z', now })
      .expect(409);

    await request(app.getHttpServer())
      .post('/v1/m3/cqrs/events')
      .send({ eventId: 'ev-m3-1', tenantId: 'ten-a', revenueIdr: 120000 })
      .expect(201);
    await request(app.getHttpServer())
      .post('/v1/m3/cqrs/events')
      .send({ eventId: 'ev-m3-1', tenantId: 'ten-a', revenueIdr: 120000 })
      .expect(201);

    const dash = await request(app.getHttpServer()).get('/v1/m3/dashboard/ten-a').expect(200);
    expect(dash.body.bookingsToday).toBe(1);
    expect(dash.body.revenueIdr).toBe(120000);

    await app.close();
  }, 15_000);

  it('menjalankan outbox microservice, Saga kompensasi, GraphQL <= 4 query, room tenant, dan p95', async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    const app = moduleRef.createNestApplication();
    await app.init();

    const m3 = moduleRef.get(M3MicroGqlPerfService);

    m3.setNotificationOnline(false);
    expect(m3.emitNotification('bk-1-confirmed').buffered).toBe(true);
    expect(m3.setNotificationOnline(true).flushed).toBe(1);

    const comp = await request(app.getHttpServer())
      .post('/v1/m3/saga/upgrade')
      .send({ tenantId: 'ten-a', failEntitlement: true })
      .expect(201);
    expect(comp.body.status).toBe('COMPENSATED');
    expect(comp.body.ownerNotified).toBe(true);

    const gql = await request(app.getHttpServer()).post('/v1/m3/graphql-dashboard').expect(201);
    expect(gql.body.count).toBe(50);
    expect(gql.body.sqlQueryCount).toBeLessThanOrEqual(4);

    expect(() => m3.joinTenantRoom('unauth', undefined)).toThrow();
    expect(m3.joinTenantRoom('c-a1', 'token:ten-a')).toBe('tenant:ten-a');
    expect(m3.joinTenantRoom('c-b1', 'token:ten-b')).toBe('tenant:ten-b');
    expect(m3.broadcastTenantRoom('ten-a', 'booking.new')).toBe(1);
    expect(m3.getRoomMessages('c-a1')).toEqual(['booking.new']);
    expect(m3.getRoomMessages('c-b1')).toEqual([]);

    expect(m3.computeP95([10, 20, 30, 40, 150])).toBe(150);

    await app.close();
  }, 15_000);
});
