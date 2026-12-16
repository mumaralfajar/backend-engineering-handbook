import { type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { CLOCK } from '../src/token.service.js';

describe('Modul 26 · Authentication (AntreRapi)', () => {
  let app: INestApplication;
  let nowMs = Date.parse('2026-12-01T09:00:00.000Z');

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(CLOCK)
      .useValue(() => new Date(nowMs))
      .compile();

    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('menolak akses /v1/auth/me tanpa Bearer token dengan 401', async () => {
    const res = await request(app.getHttpServer()).get('/v1/auth/me');
    expect(res.status).toBe(401);
    expect(res.body.status).toBe(401);
  });

  it('login sukses, mengembalikan klaim /me, dan menolak password salah', async () => {
    const badLogin = await request(app.getHttpServer())
      .post('/v1/auth/login')
      .send({ email: 'rina@salonmelati.test', password: 'PasswordSalah123' });
    expect(badLogin.status).toBe(401);

    const loginRes = await request(app.getHttpServer())
      .post('/v1/auth/login')
      .send({ email: 'rina@salonmelati.test', password: 'RahasiaMelati2026!' });
    expect(loginRes.status).toBe(201);
    expect(loginRes.body.tenantId).toBe('salon-melati');
    expect(loginRes.body.role).toBe('OWNER');

    const meRes = await request(app.getHttpServer())
      .get('/v1/auth/me')
      .set('Authorization', `Bearer ${loginRes.body.accessToken}`);
    expect(meRes.status).toBe(200);
    expect(meRes.body).toEqual({
      userId: 'usr-rina',
      email: 'rina@salonmelati.test',
      tenantId: 'salon-melati',
      role: 'OWNER',
    });
  });

  it('merotasi refresh token dan mencabut seluruh keluarga token saat reuse terdeteksi', async () => {
    const loginRes = await request(app.getHttpServer())
      .post('/v1/auth/login')
      .send({ email: 'rina@salonmelati.test', password: 'RahasiaMelati2026!' });

    const rt1 = loginRes.body.refreshToken as string;

    // Rotasi sah pertama -> menghasilkan RT2
    const refresh1 = await request(app.getHttpServer())
      .post('/v1/auth/refresh')
      .send({ refreshToken: rt1 });
    expect(refresh1.status).toBe(201);
    const rt2 = refresh1.body.refreshToken as string;
    expect(rt2).not.toBe(rt1);

    // Pemakaian ulang RT1 -> 401 dan seluruh keluarga dicabut
    const reuseAttempt = await request(app.getHttpServer())
      .post('/v1/auth/refresh')
      .send({ refreshToken: rt1 });
    expect(reuseAttempt.status).toBe(401);

    // RT2 yang baru diterbitkan ikut tercabut
    const rt2AfterReuse = await request(app.getHttpServer())
      .post('/v1/auth/refresh')
      .send({ refreshToken: rt2 });
    expect(rt2AfterReuse.status).toBe(401);
  });

  it('mengizinkan switch-tenant ke tenant milik user dan menolak tenant asing dengan 403', async () => {
    const loginRes = await request(app.getHttpServer())
      .post('/v1/auth/login')
      .send({ email: 'rina@salonmelati.test', password: 'RahasiaMelati2026!' });

    const switchOk = await request(app.getHttpServer())
      .post('/v1/auth/switch-tenant')
      .set('Authorization', `Bearer ${loginRes.body.accessToken}`)
      .send({ tenantId: 'barber-jaya' });
    expect(switchOk.status).toBe(201);
    expect(switchOk.body.tenantId).toBe('barber-jaya');
    expect(switchOk.body.role).toBe('STAFF');

    const switchForbidden = await request(app.getHttpServer())
      .post('/v1/auth/switch-tenant')
      .set('Authorization', `Bearer ${loginRes.body.accessToken}`)
      .send({ tenantId: 'klinik-asing' });
    expect(switchForbidden.status).toBe(403);
  });

  it('menolak access token setelah lewat 15 menit', async () => {
    const loginRes = await request(app.getHttpServer())
      .post('/v1/auth/login')
      .send({ email: 'rina@salonmelati.test', password: 'RahasiaMelati2026!' });

    nowMs += 16 * 60 * 1000;
    const expiredRes = await request(app.getHttpServer())
      .get('/v1/auth/me')
      .set('Authorization', `Bearer ${loginRes.body.accessToken}`);
    expect(expiredRes.status).toBe(401);
  });
});
