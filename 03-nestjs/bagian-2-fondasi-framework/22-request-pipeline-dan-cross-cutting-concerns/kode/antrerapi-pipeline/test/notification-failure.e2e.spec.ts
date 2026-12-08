// File: antrerapi-pipeline/test/notification-failure.e2e.spec.ts
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { NOTIFICATION_SENDER } from '../src/bookings/booking-notifier.js';
import { createTestApp } from './test-app.js';

// File terpisah karena nestjs-pino hanya membuat satu logger per proses.
describe('Notifikasi gagal', () => {
  it('tetap menjawab 201, menyimpan satu booking, dan mencatat warn', async () => {
    const ctx = await createTestApp((builder) =>
      builder.overrideProvider(NOTIFICATION_SENDER).useValue(async () => {
        throw new Error('notifikasi timeout');
      }),
    );
    const http = () => request(ctx.app.getHttpServer());
    ctx.clear();

    try {
      const res = await http()
        .post('/bookings')
        .set('X-Tenant', 'salon-melati')
        .set('X-Request-Id', 'web-0000-dddd')
        .send({
          customerName: 'Rani Puspita',
          serviceCode: 'CUT-BASIC',
          startsAt: '2026-12-16T10:00:00+07:00',
        })
        .expect(201);

      expect(ctx.logs().find((line) => line.msg === 'notifikasi gagal dikirim')).toMatchObject({
        level: 40,
        requestId: 'web-0000-dddd',
        bookingId: res.body.id,
        err: { message: 'notifikasi timeout' },
      });
      const list = await http().get('/bookings').set('X-Tenant', 'salon-melati').expect(200);
      expect(list.body).toHaveLength(1);
    } finally {
      await ctx.app.close();
    }
  });
});
