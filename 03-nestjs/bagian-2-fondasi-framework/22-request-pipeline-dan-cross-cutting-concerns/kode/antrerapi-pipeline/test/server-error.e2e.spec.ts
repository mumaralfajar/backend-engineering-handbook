// File: antrerapi-pipeline/test/server-error.e2e.spec.ts
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { BookingService } from '../src/bookings/booking.service.js';
import { createTestApp } from './test-app.js';

// File terpisah karena nestjs-pino hanya membuat satu logger per proses.
describe('Error 500', () => {
  it('menyembunyikan detail dari client tetapi mencatat penyebabnya di log Pino', async () => {
    const ctx = await createTestApp((builder) =>
      builder.overrideProvider(BookingService).useValue({
        list: () => {
          throw new Error('koneksi redis internal gagal');
        },
      }),
    );
    ctx.clear();

    try {
      const res = await request(ctx.app.getHttpServer())
        .get('/bookings')
        .set('X-Tenant', 'salon-melati')
        .expect(500);

      expect(JSON.stringify(res.body)).not.toContain('redis');
      const completed = ctx.logs().find((line) => line.msg === 'request errored');
      expect(completed).toMatchObject({
        level: 50,
        tenant: 'salon-melati',
        err: { message: 'koneksi redis internal gagal' },
      });
    } finally {
      await ctx.app.close();
    }
  });
});
