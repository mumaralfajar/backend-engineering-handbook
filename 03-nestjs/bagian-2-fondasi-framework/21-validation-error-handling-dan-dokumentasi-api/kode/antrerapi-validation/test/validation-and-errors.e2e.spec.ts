// File: antrerapi-validation/test/validation-and-errors.e2e.spec.ts
import 'reflect-metadata';
import {
  type INestApplication,
  StandardSchemaValidationPipe,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { ValidationProblemException } from '../src/errors/problem-details.js';
import { CLOCK_TOKEN, type Clock } from '../src/errors/problem-details.filter.js';

describe('Validasi Standard Schema, Legacy ValidationPipe, & RFC 9457 ProblemDetails', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const fixedClock: Clock = {
      nowIso: () => '2026-04-25T10:00:00.000Z',
    };

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(CLOCK_TOKEN)
      .useValue(fixedClock)
      .compile();

    app = moduleRef.createNestApplication();
    app.useGlobalPipes(
      new StandardSchemaValidationPipe({
        transform: true,
        exceptionFactory: (issues) =>
          ValidationProblemException.fromStandardSchemaIssues(issues),
      }),
    );
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('menolak payload invalid Zod lintas-field dengan application/problem+json dan errors map', async () => {
    const res = await request(app.getHttpServer())
      .post('/bookings')
      .send({
        tenant: 'salon-melati',
        customerName: 'A',
        serviceCode: 'bad code',
        startIso: '2026-05-02T14:00:00+07:00',
        endIso: '2026-05-02T12:00:00+07:00',
        priceIdr: '500',
      });

    expect(res.status).toBe(400);
    expect(res.headers['content-type']).toContain('application/problem+json');
    expect(res.body.status).toBe(400);
    expect(res.body.errorCode).toBe('VALIDATION_FAILED');
    expect(res.body.timestamp).toBe('2026-04-25T10:00:00.000Z');
    expect(res.body.errors.endIso).toBeDefined();
    expect(res.body.errors.priceIdr).toBeDefined();
  });

  it('menerima booking valid (201 + Location) dan memetakan 404, 409, 422, serta 500 tersanitasi', async () => {
    const valid = await request(app.getHttpServer())
      .post('/bookings')
      .send({
        tenant: 'studio-senja',
        customerName: 'Bima Wijaya',
        serviceCode: 'BROW-SHAPE',
        startIso: '2026-05-03T10:00:00+08:00',
        endIso: '2026-05-03T11:00:00+08:00',
        priceIdr: '95000',
      });

    expect(valid.status).toBe(201);
    expect(valid.headers['location']).toBe('/bookings/BKG-2026-002');
    expect(valid.body.timeZone).toBe('Asia/Makassar');
    expect(valid.body.priceIdr).toBe('95000');

    // 409 Konflik slot bertabrakan
    const conflict = await request(app.getHttpServer())
      .post('/bookings')
      .send({
        tenant: 'studio-senja',
        customerName: 'Sinta Dewi',
        serviceCode: 'BROW-SHAPE',
        startIso: '2026-05-03T10:30:00+08:00',
        endIso: '2026-05-03T11:30:00+08:00',
        priceIdr: '95000',
      });
    expect(conflict.status).toBe(409);
    expect(conflict.headers['content-type']).toContain('application/problem+json');
    expect(conflict.body.errorCode).toBe('SLOT_CONFLICT');

    // 422 Durasi slot melebihi batas 240 menit
    const tooLong = await request(app.getHttpServer())
      .post('/bookings')
      .send({
        tenant: 'studio-senja',
        customerName: 'Tania Putri',
        serviceCode: 'SPA-FULL',
        startIso: '2026-05-04T09:00:00+08:00',
        endIso: '2026-05-04T15:00:00+08:00',
        priceIdr: '450000',
      });
    expect(tooLong.status).toBe(422);
    expect(tooLong.body.errorCode).toBe('SLOT_DURATION_EXCEEDED');

    // 404 Booking tidak ditemukan
    const missing = await request(app.getHttpServer()).get(
      '/bookings/BKG-9999-999',
    );
    expect(missing.status).toBe(404);
    expect(missing.body.errorCode).toBe('BOOKING_NOT_FOUND');

    // 500 Crash tersanitasi tanpa kebocoran URL Redis internal
    const crash = await request(app.getHttpServer()).post(
      '/bookings/diagnostics/crash',
    );
    expect(crash.status).toBe(500);
    expect(crash.headers['content-type']).toContain('application/problem+json');
    expect(JSON.stringify(crash.body)).not.toContain('redis://internal-prod');
  });

  it('menolak properti asing dan format salah di endpoint legacy ValidationPipe class-validator', async () => {
    const invalidLegacy = await request(app.getHttpServer())
      .post('/legacy/coupons')
      .send({
        code: 'bad',
        discountPercent: 90,
        roleOverride: 'admin',
      });

    expect(invalidLegacy.status).toBe(400);
    expect(invalidLegacy.headers['content-type']).toContain(
      'application/problem+json',
    );
    expect(invalidLegacy.body.errors).toBeDefined();

    const validLegacy = await request(app.getHttpServer())
      .post('/legacy/coupons')
      .send({
        code: 'MELATI20',
        discountPercent: 20,
      });
    expect(validLegacy.status).toBe(201);
    expect(validLegacy.body.code).toBe('MELATI20');
  });
});
