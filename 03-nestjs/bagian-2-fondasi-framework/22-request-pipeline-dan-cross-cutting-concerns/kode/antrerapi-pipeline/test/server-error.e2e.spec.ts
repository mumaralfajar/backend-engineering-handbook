// File: antrerapi-pipeline/test/server-error.e2e.spec.ts
import { type ArgumentsHost, Logger } from '@nestjs/common';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { BookingService } from '../src/bookings/booking.service.js';
import { ProblemDetailsFilter } from '../src/errors/problem-details.filter.js';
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

  it('mencatat error dengan err dan stack trace saat kegagalan 500 terjadi sebelum pipeline Pino', () => {
    const errorSpy = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => {});
    const jsonSpy = vi.fn();
    const res = {
      status: vi.fn().mockReturnValue({ json: jsonSpy }),
      setHeader: vi.fn(),
    };
    const host = {
      switchToHttp: () => ({
        getRequest: () => ({ id: 'req-pre-500', method: 'GET', url: '/bookings?token=rahasia' }),
        getResponse: () => res,
      }),
    } as unknown as ArgumentsHost;
    const boom = new Error('middleware pre-pipeline gagal');

    try {
      new ProblemDetailsFilter().catch(boom, host);

      expect(errorSpy).toHaveBeenCalledWith(
        { requestId: 'req-pre-500', method: 'GET', path: '/bookings', status: 500, err: boom },
        'kegagalan sebelum pipeline',
      );
      expect(res.status).toHaveBeenCalledWith(500);
      expect(jsonSpy).toHaveBeenCalledWith(expect.objectContaining({ status: 500, requestId: 'req-pre-500' }));
    } finally {
      errorSpy.mockRestore();
    }
  });
});
