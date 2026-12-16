import { type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { SECURITY_CLOCK } from '../src/rate-limiter.service.js';

describe('Modul 28 · Security Hardening & Kepatuhan (AntreRapi)', () => {
  let app: INestApplication;
  const fixedNow = new Date('2026-12-01T10:00:00.000Z');

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(SECURITY_CLOCK)
      .useValue(() => fixedNow)
      .compile();

    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('memasang header keamanan dan memvalidasi allowedOrigins untuk widget API key', async () => {
    const allowed = await request(app.getHttpServer())
      .get('/v1/widget/availability')
      .set('x-tenant-slug', 'salon-melati')
      .set('x-api-key', 'wk_melati_live')
      .set('origin', 'https://salonmelati.co.id');
    expect(allowed.status).toBe(200);
    expect(allowed.headers['x-content-type-options']).toBe('nosniff');
    expect(allowed.headers['access-control-allow-origin']).toBe('https://salonmelati.co.id');

    const blocked = await request(app.getHttpServer())
      .get('/v1/widget/availability')
      .set('x-tenant-slug', 'salon-melati')
      .set('x-api-key', 'wk_melati_live')
      .set('origin', 'https://evil-site.example');
    expect(blocked.status).toBe(403);
  });

  it('mengembalikan 429 dan Retry-After saat rate limit per tenant terlampaui', async () => {
    for (let i = 0; i < 3; i += 1) {
      const ok = await request(app.getHttpServer())
        .get('/v1/widget/availability')
        .set('x-tenant-slug', 'barber-jaya');
      expect(ok.status).toBe(200);
    }

    const limited = await request(app.getHttpServer())
      .get('/v1/widget/availability')
      .set('x-tenant-slug', 'barber-jaya');
    expect(limited.status).toBe(429);
    expect(Number(limited.headers['retry-after'])).toBeGreaterThan(0);
    expect(limited.body.status).toBe(429);
  });

  it('menolak mass assignment dengan z.strictObject dan mencatat AuditEntry append-only', async () => {
    const massAssign = await request(app.getHttpServer())
      .patch('/v1/services/potong-cuci')
      .set('x-tenant-slug', 'salon-melati')
      .send({ priceIdr: 85000, role: 'OWNER' });
    expect(massAssign.status).toBe(400);

    const validUpdate = await request(app.getHttpServer())
      .patch('/v1/services/potong-cuci')
      .set('x-tenant-slug', 'salon-melati')
      .send({ priceIdr: 90000 });
    expect(validUpdate.status).toBe(200);
    expect(validUpdate.body.priceIdr).toBe(90000);

    const auditRes = await request(app.getHttpServer())
      .get('/v1/audit-entries')
      .set('x-tenant-slug', 'salon-melati');
    expect(auditRes.status).toBe(200);
    expect(auditRes.body).toHaveLength(1);
    expect(auditRes.body[0].before).toEqual({ priceIdr: 75000 });
    expect(auditRes.body[0].after).toEqual({ priceIdr: 90000 });
  });

  it('menjalankan ekspor PII termasking dan anonimisasi UU PDP', async () => {
    const exported = await request(app.getHttpServer()).get('/v1/privacy/customers/cust-1/export');
    expect(exported.status).toBe(200);
    expect(exported.body.maskedEmail).toBe('si***@contoh.test');
    expect(exported.body.maskedPhone).toBe('0812****90');

    const anonymized = await request(app.getHttpServer()).post('/v1/privacy/customers/cust-1/anonymize');
    expect(anonymized.status).toBe(201);
    expect(anonymized.body.name).toBe('Pelanggan Terhapus');
    expect(anonymized.body.anonymized).toBe(true);
  });
});
