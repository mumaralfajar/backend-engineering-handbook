import 'reflect-metadata';
import { type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';

describe('Capstone SaaS Booking Multi-tenant M1 (AntreRapi)', () => {
  let app: INestApplication;

  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  it('memvalidasi tenant slug, availability BR-04/BR-05/BR-06 & 50 request paralel BR-10', async () => {
    const server = app.getHttpServer();

    const badSlug = await request(server)
      .post('/v1/tenants')
      .send({ slug: 'admin', name: 'Admin', timezone: 'Asia/Makassar' });
    expect(badSlug.status).toBe(400);

    const created = await request(server)
      .post('/v1/tenants')
      .send({ slug: 'salon-melati', name: 'Salon Melati', timezone: 'Asia/Makassar' });
    expect(created.status).toBe(201);

    const dup = await request(server)
      .post('/v1/tenants')
      .send({ slug: 'salon-melati', name: 'Salon Melati', timezone: 'Asia/Makassar' });
    expect(dup.status).toBe(409);

    const avail = await request(server)
      .get('/v1/availability?date=2026-12-10')
      .set('X-Tenant-Slug', 'salon-melati');
    expect(avail.status).toBe(200);
    expect(avail.body.slots[0]).toBe('2026-12-10T09:00:00+08:00');
    expect(avail.body.slots[avail.body.slots.length - 1]).toBe('2026-12-10T16:15:00+08:00');

    const holiday = await request(server)
      .get('/v1/availability?date=2026-01-01')
      .set('X-Tenant-Slug', 'salon-melati');
    expect(holiday.body.slots).toEqual([]);

    const parallel = await Promise.all(
      Array.from({ length: 50 }, (_, idx) =>
        request(server)
          .post('/v1/bookings')
          .set('X-Tenant-Slug', 'salon-melati')
          .set('Idempotency-Key', `parallel-${idx}`)
          .send({
            staffId: 'STF-01',
            serviceId: 'SVC-01',
            startIso: '2026-12-10T09:00:00+08:00',
            customerName: `User-${idx}`,
          })
      )
    );
    const okCount = parallel.filter((r) => r.status === 201).length;
    const conflictCount = parallel.filter((r) => r.status === 409).length;
    expect(okCount).toBe(1);
    expect(conflictCount).toBe(49);
  });

  it('mendukung idempotency replay BR-12 dan menolak reschedule ke-3 / < 3 jam BR-13', async () => {
    const server = app.getHttpServer();
    await request(server)
      .post('/v1/tenants')
      .send({ slug: 'klinik-cantik', name: 'Klinik Cantik', timezone: 'Asia/Jakarta' });

    const bk1 = await request(server)
      .post('/v1/bookings')
      .set('X-Tenant', 'klinik-cantik')
      .set('Idempotency-Key', 'idem-m1')
      .send({
        staffId: 'STF-02',
        serviceId: 'SVC-02',
        startIso: '2026-12-10T14:00:00+07:00',
        customerName: 'Nadia',
      });
    expect(bk1.status).toBe(201);

    const replay = await request(server)
      .post('/v1/bookings')
      .set('X-Tenant-Slug', 'klinik-cantik')
      .set('Idempotency-Key', 'idem-m1')
      .send({
        staffId: 'STF-02',
        serviceId: 'SVC-02',
        startIso: '2026-12-10T14:00:00+07:00',
        customerName: 'Nadia',
      });
    expect(replay.body.replayed).toBe(true);
    expect(replay.body.booking.id).toBe(bk1.body.booking.id);

    const late = await request(server)
      .patch(`/v1/bookings/${bk1.body.booking.id}/reschedule`)
      .set('X-Tenant-Slug', 'klinik-cantik')
      .send({ newStartIso: '2026-12-11T10:00:00+07:00', nowIso: '2026-12-10T12:00:00+07:00' });
    expect(late.status).toBe(409);

    const r1 = await request(server)
      .patch(`/v1/bookings/${bk1.body.booking.id}/reschedule`)
      .set('X-Tenant-Slug', 'klinik-cantik')
      .send({ newStartIso: '2026-12-11T10:00:00+07:00', nowIso: '2026-12-09T10:00:00+07:00' });
    expect(r1.status).toBe(200);

    const r2 = await request(server)
      .patch(`/v1/bookings/${bk1.body.booking.id}/reschedule`)
      .set('X-Tenant-Slug', 'klinik-cantik')
      .send({ newStartIso: '2026-12-12T10:00:00+07:00', nowIso: '2026-12-09T10:00:00+07:00' });
    expect(r2.status).toBe(200);

    const r3 = await request(server)
      .patch(`/v1/bookings/${bk1.body.booking.id}/reschedule`)
      .set('X-Tenant-Slug', 'klinik-cantik')
      .send({ newStartIso: '2026-12-13T10:00:00+07:00', nowIso: '2026-12-09T10:00:00+07:00' });
    expect(r3.status).toBe(409);
  });
});
