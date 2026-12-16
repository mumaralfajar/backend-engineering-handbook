import 'reflect-metadata';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { BookingAggregate, SubscriptionAggregate } from '../src/aggregates.js';
import { Money, TenantId, TimeRange } from '../src/value-objects.js';

describe('Modul 36 · DDD Value Objects & Aggregates', () => {
  it('menegakkan invariant reschedule maksimal 2x dan window 3 jam (BR-13)', async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    const app = moduleRef.createNestApplication();
    await app.init();

    const now = '2026-12-19T12:00:00Z';
    await request(app.getHttpServer())
      .post('/v1/ddd/bookings/bk-1/reschedule')
      .send({ startsAt: '2026-12-21T09:00:00Z', endsAt: '2026-12-21T10:00:00Z', now })
      .expect(201);

    await request(app.getHttpServer())
      .post('/v1/ddd/bookings/bk-1/reschedule')
      .send({ startsAt: '2026-12-22T09:00:00Z', endsAt: '2026-12-22T10:00:00Z', now })
      .expect(201);

    await request(app.getHttpServer())
      .post('/v1/ddd/bookings/bk-1/reschedule')
      .send({ startsAt: '2026-12-23T09:00:00Z', endsAt: '2026-12-23T10:00:00Z', now })
      .expect(409);

    await request(app.getHttpServer())
      .post('/v1/ddd/subscriptions/sub-1/past-due')
      .expect(201)
      .expect((res) => expect(res.body.status).toBe('PAST_DUE'));

    await app.close();
  }, 15_000);

  it('memvalidasi Value Objects dan SubscriptionAggregate', () => {
    expect(() => Money.idr(-1n)).toThrow();
    expect(Money.idr(50000n).add(Money.idr(25000n)).value).toBe(75000n);

    const r1 = TimeRange.create(new Date('2026-12-20T09:00:00Z'), new Date('2026-12-20T10:00:00Z'));
    const r2 = TimeRange.create(new Date('2026-12-20T09:30:00Z'), new Date('2026-12-20T10:30:00Z'));
    expect(r1.overlaps(r2)).toBe(true);

    const bk = new BookingAggregate('bk-2', TenantId.of('ten-a'), r1, Money.idr(50000n));
    bk.cancel(new Date('2026-12-19T09:00:00Z'), 2);
    expect(bk.currentStatus).toBe('CANCELLED');
    expect(bk.pullDomainEvents()[0].name).toBe('BookingCancelled');

    const sub = new SubscriptionAggregate('sub-x');
    sub.markPastDue();
    sub.suspend();
    expect(sub.currentStatus).toBe('SUSPENDED');
  });
});
