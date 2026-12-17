import { type INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';
import type { Role } from '../src/authz.types.js';

describe('Modul 27 · Authorization RBAC + ABAC (AntreRapi)', () => {
  let app: INestApplication;
  let jwtService: JwtService;

  const signToken = (payload: { sub: string; tenantId: string; role: Role; staffId?: string }) =>
    jwtService.sign(payload);

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication();
    await app.init();
    jwtService = moduleRef.get(JwtService);
  });

  afterAll(async () => {
    await app.close();
  });

  it('menolak request tanpa JWT (401) dan mengabaikan header x-mock-role palsu', async () => {
    const unauth = await request(app.getHttpServer()).get('/v1/billing/subscription');
    expect(unauth.status).toBe(401);

    const staffToken = signToken({ sub: 'usr-sari', tenantId: 'salon-melati', role: 'STAFF', staffId: 'stf-sari' });
    const spoofed = await request(app.getHttpServer())
      .get('/v1/billing/subscription')
      .set('Authorization', `Bearer ${staffToken}`)
      .set('x-mock-role', 'OWNER')
      .set('x-tenant-slug', 'barber-jaya');
    expect(spoofed.status).toBe(403);
  });

  it('OWNER bisa melihat billing, ADMIN dan STAFF ditolak 403', async () => {
    const ownerToken = signToken({ sub: 'usr-rina', tenantId: 'salon-melati', role: 'OWNER' });
    const ownerRes = await request(app.getHttpServer())
      .get('/v1/billing/subscription')
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(ownerRes.status).toBe(200);
    expect(ownerRes.body.plan).toBe('PRO');

    const adminToken = signToken({ sub: 'usr-admin', tenantId: 'salon-melati', role: 'ADMIN' });
    const adminRes = await request(app.getHttpServer())
      .get('/v1/billing/subscription')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminRes.status).toBe(403);
    expect(adminRes.body.status).toBe(403);
  });

  it('ADMIN bisa membuat layanan baru dan mengubah booking mana saja di tenant-nya', async () => {
    const adminToken = signToken({ sub: 'usr-admin', tenantId: 'salon-melati', role: 'ADMIN' });
    const svcRes = await request(app.getHttpServer())
      .post('/v1/services')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Creambath' });
    expect(svcRes.status).toBe(201);

    const patchRes = await request(app.getHttpServer())
      .patch('/v1/bookings/bkg-2')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'CHECKED_IN' });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.status).toBe('CHECKED_IN');
  });

  it('STAFF hanya boleh mengubah booking miliknya sendiri dan ditolak 403 untuk staf lain', async () => {
    const staffToken = signToken({ sub: 'usr-sari', tenantId: 'salon-melati', role: 'STAFF', staffId: 'stf-sari' });
    const ownBooking = await request(app.getHttpServer())
      .patch('/v1/bookings/bkg-1')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ status: 'CHECKED_IN' });
    expect(ownBooking.status).toBe(200);

    const otherStaffBooking = await request(app.getHttpServer())
      .patch('/v1/bookings/bkg-2')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ status: 'CHECKED_IN' });
    expect(otherStaffBooking.status).toBe(403);
    expect(otherStaffBooking.body.type).toContain('forbidden-booking-ownership');
  });

  it('akses booking milik tenant lain mengembalikan 404 tanpa membocorkan eksistensi', async () => {
    const ownerToken = signToken({ sub: 'usr-rina', tenantId: 'salon-melati', role: 'OWNER' });
    const crossTenant = await request(app.getHttpServer())
      .patch('/v1/bookings/bkg-3')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ status: 'CHECKED_IN' });
    expect(crossTenant.status).toBe(404);
  });
});
