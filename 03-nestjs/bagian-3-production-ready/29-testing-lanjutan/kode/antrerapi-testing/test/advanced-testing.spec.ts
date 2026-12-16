import { type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { BookingStore } from '../src/booking.store.js';
import { CLOCK } from '../src/clock.token.js';
import { PaymentContractVerifier } from '../src/payment-gateway.port.js';
import { BookingBuilder } from './builders/booking.builder.js';

describe('Modul 29 · Testing Lanjutan (AntreRapi)', () => {
  let app: INestApplication;
  let store: BookingStore;
  let fakeNowMs = Date.parse('2026-12-10T07:00:00.000Z');

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(CLOCK)
      .useValue(() => new Date(fakeNowMs))
      .compile();

    app = moduleRef.createNestApplication();
    store = moduleRef.get(BookingStore);
    await app.init();
  });

  beforeEach(() => {
    store.clear();
    fakeNowMs = Date.parse('2026-12-10T07:00:00.000Z');
  });

  afterAll(async () => {
    await app.close();
  });

  it('overrideProvider(CLOCK) menguji batas pembatalan 2 jam secara deterministik', async () => {
    store.save(new BookingBuilder().withId('bkg-1').forTenant('salon-melati').startsAt('2026-12-10T10:00:00.000Z').build());

    // 3 jam sebelum jadwal -> sukses cancel
    const ok = await request(app.getHttpServer())
      .post('/v1/bookings/bkg-1/cancel')
      .set('x-tenant-slug', 'salon-melati');
    expect(ok.status).toBe(201);
    expect(ok.body.status).toBe('CANCELLED');

    // Simpan booking baru, majukan jam menjadi 1 jam sebelum jadwal -> 409 Conflict
    store.save(new BookingBuilder().withId('bkg-2').forTenant('salon-melati').startsAt('2026-12-10T10:00:00.000Z').build());
    fakeNowMs = Date.parse('2026-12-10T09:00:00.000Z');

    const tooLate = await request(app.getHttpServer())
      .post('/v1/bookings/bkg-2/cancel')
      .set('x-tenant-slug', 'salon-melati');
    expect(tooLate.status).toBe(409);
  });

  it('test isolasi multi-tenant memastikan ID tenant lain mengembalikan 404 di seluruh endpoint', async () => {
    store.save(new BookingBuilder().withId('bkg-melati-99').forTenant('salon-melati').build());

    const getFromOther = await request(app.getHttpServer())
      .get('/v1/bookings/bkg-melati-99')
      .set('x-tenant', 'barber-jaya');
    expect(getFromOther.status).toBe(404);

    const cancelFromOther = await request(app.getHttpServer())
      .post('/v1/bookings/bkg-melati-99/cancel')
      .set('x-tenant-slug', 'barber-jaya');
    expect(cancelFromOther.status).toBe(404);
  });

  it('contract test memverifikasi signature SHA-512 webhook payment gateway', () => {
    const serverKey = 'SB-Mid-server-test-key';
    const sig = PaymentContractVerifier.sign('ORD-2026-01', '200', '56000.00', serverKey);

    expect(
      PaymentContractVerifier.verify(
        {
          order_id: 'ORD-2026-01',
          status_code: '200',
          gross_amount: '56000.00',
          transaction_status: 'settlement',
          signature_key: sig,
        },
        serverKey,
      ),
    ).toBe(true);

    expect(
      PaymentContractVerifier.verify(
        {
          order_id: 'ORD-2026-01',
          status_code: '200',
          gross_amount: '56000',
          transaction_status: 'settlement',
          signature_key: sig,
        },
        serverKey,
      ),
    ).toBe(false);
  });
});
