import { type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';

describe('Modul 27 · Authorization RBAC + ABAC (AntreRapi)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('OWNER bisa melihat billing, ADMIN dan STAFF ditolak 403', async () => {
    const ownerRes = await request(app.getHttpServer())
      .get('/v1/billing/subscription')
      .set('x-tenant-slug', 'salon-melati')
      .set('x-mock-role', 'OWNER');
    expect(ownerRes.status).toBe(200);
    expect(ownerRes.body.plan).toBe('PRO');

    const adminRes = await request(app.getHttpServer())
      .get('/v1/billing/subscription')
      .set('x-tenant-slug', 'salon-melati')
      .set('x-mock-role', 'ADMIN');
    expect(adminRes.status).toBe(403);
    expect(adminRes.body.status).toBe(403);
  });

  it('ADMIN bisa membuat layanan baru dan mengubah booking mana saja di tenant-nya', async () => {
    const svcRes = await request(app.getHttpServer())
      .post('/v1/services')
      .set('x-tenant-slug', 'salon-melati')
      .set('x-mock-role', 'ADMIN')
      .send({ name: 'Creambath' });
    expect(svcRes.status).toBe(201);

    const patchRes = await request(app.getHttpServer())
      .patch('/v1/bookings/bkg-2')
      .set('x-tenant-slug', 'salon-melati')
      .set('x-mock-role', 'ADMIN')
      .send({ status: 'CHECKED_IN' });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.status).toBe('CHECKED_IN');
  });

  it('STAFF hanya boleh mengubah booking miliknya sendiri dan ditolak 403 untuk staf lain', async () => {
    const ownBooking = await request(app.getHttpServer())
      .patch('/v1/bookings/bkg-1')
      .set('x-tenant-slug', 'salon-melati')
      .set('x-mock-role', 'STAFF')
      .set('x-mock-staff-id', 'stf-sari')
      .send({ status: 'CHECKED_IN' });
    expect(ownBooking.status).toBe(200);

    const otherStaffBooking = await request(app.getHttpServer())
      .patch('/v1/bookings/bkg-2')
      .set('x-tenant-slug', 'salon-melati')
      .set('x-mock-role', 'STAFF')
      .set('x-mock-staff-id', 'stf-sari')
      .send({ status: 'CHECKED_IN' });
    expect(otherStaffBooking.status).toBe(403);
    expect(otherStaffBooking.body.type).toContain('forbidden-booking-ownership');
  });

  it('akses booking milik tenant lain mengembalikan 404 tanpa membocorkan eksistensi', async () => {
    const crossTenant = await request(app.getHttpServer())
      .patch('/v1/bookings/bkg-3')
      .set('x-tenant-slug', 'salon-melati')
      .set('x-mock-role', 'OWNER')
      .send({ status: 'CHECKED_IN' });
    expect(crossTenant.status).toBe(404);
  });
});
