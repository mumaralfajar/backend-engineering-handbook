import 'reflect-metadata';
import { type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { createHash } from 'node:crypto';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { M2_CLOCK } from '../src/m2-clock.token.js';

describe('Capstone SaaS Booking Multi-tenant M2 (AntreRapi)', () => {
  let app: INestApplication;
  let fakeNowMs = Date.parse('2026-12-10T09:00:00.000Z');

  beforeEach(async () => {
    fakeNowMs = Date.parse('2026-12-10T09:00:00.000Z');
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(M2_CLOCK)
      .useValue(() => new Date(fakeNowMs))
      .compile();
    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  it('menegakkan auth rotation, ownership ABAC 403, dan isolasi tenant 404', async () => {
    const server = app.getHttpServer();

    const rinaLogin = await request(server)
      .post('/v1/m2/auth/login')
      .send({ email: 'rina@salonmelati.test', password: 'MelatiM2!', tenantId: 'salon-melati' });
    expect(rinaLogin.status).toBe(201);

    const rot1 = await request(server)
      .post('/v1/m2/auth/refresh')
      .send({ refreshToken: rinaLogin.body.refreshToken });
    expect(rot1.status).toBe(201);

    // Reuse refresh token lama -> 401 dan keluarga token dicabut
    const reuse = await request(server)
      .post('/v1/m2/auth/refresh')
      .send({ refreshToken: rinaLogin.body.refreshToken });
    expect(reuse.status).toBe(401);

    // Staff Sari mengubah booking milik sendiri -> 200; milik staf lain -> 403; milik tenant lain -> 404
    const sariLogin = await request(server)
      .post('/v1/m2/auth/login')
      .send({ email: 'sari@salonmelati.test', password: 'SariM2!' });
    const own = await request(server)
      .patch('/v1/m2/bookings/bkg-m2-1')
      .set('Authorization', `Bearer ${sariLogin.body.accessToken}`)
      .send({ status: 'CHECKED_IN' });
    expect(own.status).toBe(200);

    const otherStaff = await request(server)
      .patch('/v1/m2/bookings/bkg-m2-2')
      .set('Authorization', `Bearer ${sariLogin.body.accessToken}`)
      .send({ status: 'CHECKED_IN' });
    expect(otherStaff.status).toBe(403);

    const otherTenant = await request(server)
      .patch('/v1/m2/bookings/bkg-m2-3')
      .set('Authorization', `Bearer ${sariLogin.body.accessToken}`)
      .send({ status: 'CHECKED_IN' });
    expect(otherTenant.status).toBe(404);
  });

  it('menegakkan widget allowedOrigins, rate limit 429, cache t:{tenantId}: + invalidasi, audit & signed export', async () => {
    const server = app.getHttpServer();

    const badOrigin = await request(server)
      .get('/v1/m2/widget/availability?date=2026-12-10')
      .set('x-api-key', 'wk_melati')
      .set('origin', 'https://evil.test')
      .set('x-tenant-slug', 'salon-melati');
    expect(badOrigin.status).toBe(403);

    const hit1 = await request(server)
      .get('/v1/m2/widget/availability?date=2026-12-10')
      .set('x-api-key', 'wk_melati')
      .set('origin', 'https://salonmelati.co.id')
      .set('x-tenant-slug', 'salon-melati');
    expect(hit1.status).toBe(200);
    expect(hit1.headers['x-cache']).toBe('MISS');

    const hit2 = await request(server)
      .get('/v1/m2/widget/availability?date=2026-12-10')
      .set('x-api-key', 'wk_melati')
      .set('origin', 'https://salonmelati.co.id')
      .set('x-tenant-slug', 'salon-melati');
    expect(hit2.headers['x-cache']).toBe('HIT');

    await request(server)
      .post('/v1/m2/cache/invalidate')
      .set('x-tenant-slug', 'salon-melati')
      .send({ date: '2026-12-10' });

    const hit3 = await request(server)
      .get('/v1/m2/widget/availability?date=2026-12-10')
      .set('x-api-key', 'wk_melati')
      .set('origin', 'https://salonmelati.co.id')
      .set('x-tenant-slug', 'salon-melati');
    expect(hit3.headers['x-cache']).toBe('MISS');

    // Request ke-4 dalam 1 menit -> 429 + Retry-After
    const limited = await request(server)
      .get('/v1/m2/widget/availability?date=2026-12-10')
      .set('x-api-key', 'wk_melati')
      .set('origin', 'https://salonmelati.co.id')
      .set('x-tenant-slug', 'salon-melati');
    expect(limited.status).toBe(429);
    expect(Number(limited.headers['retry-after'])).toBeGreaterThan(0);

    // Audit & signed URL 24 jam
    await request(server)
      .post('/v1/m2/audit')
      .set('x-tenant-slug', 'salon-melati')
      .send({ priceIdr: 80000 });
    const audits = await request(server).get('/v1/m2/audit').set('x-tenant-slug', 'salon-melati');
    expect(audits.body).toHaveLength(1);

    const expRes = await request(server).post('/v1/m2/exports/cust-1').set('x-tenant-slug', 'salon-melati');
    const validExp = await request(server).get(
      `/v1/m2/exports/verify?key=${encodeURIComponent(expRes.body.key)}&exp=${expRes.body.exp}&sig=${expRes.body.sig}`,
    );
    expect(validExp.body.valid).toBe(true);
  });

  it('menjalankan delayed job, outbox idempotent, webhook SHA-512, dan notifikasi', async () => {
    const server = app.getHttpServer();

    await request(server).post('/v1/m2/jobs').send({ id: 'hold-1', delayMs: 900_000 });
    await request(server).post('/v1/m2/jobs').send({ id: 'rem-old', delayMs: 1_800_000 });
    await request(server).delete('/v1/m2/jobs/rem-old');

    fakeNowMs += 2_000_000;
    const ticked = await request(server).post('/v1/m2/jobs/tick');
    expect(ticked.body.ran).toEqual(['hold-1']);

    const outboxRes = await request(server)
      .post('/v1/m2/outbox/emit')
      .set('x-tenant-slug', 'salon-melati')
      .send({ type: 'booking.confirmed' });
    expect(outboxRes.body.activityLogs).toHaveLength(1);

    const badWebhook = await request(server).post('/v1/m2/webhooks/gateway').send({
      order_id: 'ORD-M2',
      status_code: '200',
      gross_amount: '50000.00',
      transaction_status: 'settlement',
      signature_key: 'salah',
    });
    expect(badWebhook.status).toBe(401);

    const sig = createHash('sha512').update('ORD-M220050000.00SB-Mid-capstone').digest('hex');
    for (let i = 0; i < 3; i += 1) {
      const ok = await request(server).post('/v1/m2/webhooks/gateway').send({
        order_id: 'ORD-M2',
        status_code: '200',
        gross_amount: '50000.00',
        transaction_status: 'settlement',
        signature_key: sig,
      });
      expect(ok.status).toBe(200);
      expect(ok.body.transitions).toBe(1);
    }

    const notif = await request(server).post('/v1/m2/notifications').send({
      channel: 'WHATSAPP',
      template: 'booking_confirmed',
      to: '628123456789',
    });
    expect(notif.status).toBe(201);
  });
});
