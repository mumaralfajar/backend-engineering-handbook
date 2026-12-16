import 'reflect-metadata';
import { type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';

describe('Modul 25 · Transaksi, Anti Double-Booking & Idempotency (NestJS)', () => {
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

  it('mencegah double-booking saat dua request paralel datang bersamaan (201 vs 409)', async () => {
    const server = app.getHttpServer();
    const [resA, resB] = await Promise.all([
      request(server)
        .post('/v1/bookings')
        .set('X-Tenant-Slug', 'salon-melati')
        .set('Idempotency-Key', 'bk-key-1')
        .send({ staffId: 'STF-01', slotIso: '2026-09-01T10:00:00+07:00', customerName: 'Rina' }),
      request(server)
        .post('/v1/bookings')
        .set('X-Tenant-Slug', 'salon-melati')
        .set('Idempotency-Key', 'bk-key-2')
        .send({ staffId: 'STF-01', slotIso: '2026-09-01T10:00:00+07:00', customerName: 'Budi' }),
    ]);

    const statuses = [resA.status, resB.status].sort();
    expect(statuses).toEqual([201, 409]);
  });

  it('mendukung idempotency replay dan menolak payload berbeda pada key yang sama', async () => {
    const server = app.getHttpServer();
    const first = await request(server)
      .post('/v1/bookings')
      .set('X-Tenant', 'barber-joko')
      .set('Idempotency-Key', 'idem-99')
      .send({ staffId: 'STF-02', slotIso: '2026-09-01T11:00:00+07:00', customerName: 'Andi' });

    expect(first.status).toBe(201);
    expect(first.body.replayed).toBe(false);

    const replay = await request(server)
      .post('/v1/bookings')
      .set('X-Tenant-Slug', 'barber-joko')
      .set('Idempotency-Key', 'idem-99')
      .send({ staffId: 'STF-02', slotIso: '2026-09-01T11:00:00+07:00', customerName: 'Andi' });

    expect(replay.status).toBe(201);
    expect(replay.body.replayed).toBe(true);
    expect(replay.body.booking.id).toBe(first.body.booking.id);

    const mismatch = await request(server)
      .post('/v1/bookings')
      .set('X-Tenant-Slug', 'barber-joko')
      .set('Idempotency-Key', 'idem-99')
      .send({ staffId: 'STF-02', slotIso: '2026-09-01T11:00:00+07:00', customerName: 'Sari' });

    expect(mismatch.status).toBe(409);
  });

  it('menolak optimistic locking conflict bila expectedSlotVersion tidak cocok', async () => {
    const server = app.getHttpServer();
    const res = await request(server)
      .post('/v1/bookings')
      .set('X-Tenant-Slug', 'klinik-sehat')
      .set('Idempotency-Key', 'idem-ver-1')
      .send({
        staffId: 'STF-05',
        slotIso: '2026-09-01T14:00:00+07:00',
        customerName: 'Dina',
        expectedSlotVersion: 99,
      });

    expect(res.status).toBe(409);
  });
});
