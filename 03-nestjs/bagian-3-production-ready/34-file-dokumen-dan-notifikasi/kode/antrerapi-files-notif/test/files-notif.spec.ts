import { type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { NotificationService } from '../src/notification.service.js';
import { FILES_CLOCK } from '../src/storage.service.js';

describe('Modul 34 · File, Dokumen & Notifikasi (AntreRapi)', () => {
  let app: INestApplication;
  let notif: NotificationService;
  let fakeNowMs = Date.parse('2026-12-10T10:00:00.000Z');

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(FILES_CLOCK)
      .useValue(() => new Date(fakeNowMs))
      .compile();

    app = moduleRef.createNestApplication();
    notif = moduleRef.get(NotificationService);
    await app.init();
  });

  beforeEach(() => {
    notif.reset();
    fakeNowMs = Date.parse('2026-12-10T10:00:00.000Z');
  });

  afterAll(async () => {
    await app.close();
  });

  it('memvalidasi magic bytes upload PNG/PDF dan menolak file palsu dengan 400', async () => {
    const fakePdf = Buffer.from('<script>alert(1)</script>', 'utf8').toString('base64');
    const bad = await request(app.getHttpServer())
      .post('/v1/files/upload')
      .set('x-tenant-slug', 'salon-melati')
      .send({ mimeType: 'application/pdf', contentBase64: fakePdf });
    expect(bad.status).toBe(400);

    const validPdf = Buffer.from('%PDF-1.7\n%ok', 'utf8').toString('base64');
    const ok = await request(app.getHttpServer())
      .post('/v1/files/upload')
      .set('x-tenant-slug', 'salon-melati')
      .send({ mimeType: 'application/pdf', contentBase64: validPdf });
    expect(ok.status).toBe(201);
    expect(ok.body.objectKey).toMatch(/^t\/salon-melati\/uploads\/.+\.pdf$/);
  });

  it('menerbitkan signed URL 24 jam untuk ekspor pelanggan dan menolaknya setelah kedaluwarsa', async () => {
    const expRes = await request(app.getHttpServer())
      .post('/v1/exports/customer/cust-1')
      .set('x-tenant-slug', 'salon-melati');
    expect(expRes.status).toBe(201);

    const dlOk = await request(app.getHttpServer()).get(expRes.body.downloadPath);
    expect(dlOk.status).toBe(200);
    expect(JSON.parse(dlOk.body.decoded).customerId).toBe('cust-1');

    // Maju 25 jam -> signed URL kedaluwarsa (403)
    fakeNowMs += 25 * 60 * 60 * 1000;
    const dlExpired = await request(app.getHttpServer()).get(expRes.body.downloadPath);
    expect(dlExpired.status).toBe(403);
  });

  it('mengirim email (Mailpit) dan template WhatsApp serta menegakkan kuota bulanan', async () => {
    const emailRes = await request(app.getHttpServer())
      .post('/v1/notifications/send')
      .set('x-tenant-slug', 'salon-melati')
      .send({
        channel: 'EMAIL',
        recipient: 'siti@contoh.test',
        subjectOrTemplate: 'Konfirmasi Booking MLT-1001',
        params: { text: 'Booking Anda dikonfirmasi.' },
      });
    expect(emailRes.status).toBe(201);

    for (let i = 0; i < 2; i += 1) {
      const waOk = await request(app.getHttpServer())
        .post('/v1/notifications/send')
        .set('x-tenant-slug', 'salon-melati')
        .send({
          channel: 'WHATSAPP',
          recipient: '628123456789',
          subjectOrTemplate: i === 0 ? 'booking_confirmed' : 'booking_reminder_h1',
          params: { customerName: 'Siti' },
        });
      expect(waOk.status).toBe(201);
    }

    const waOverQuota = await request(app.getHttpServer())
      .post('/v1/notifications/send')
      .set('x-tenant-slug', 'salon-melati')
      .send({
        channel: 'WHATSAPP',
        recipient: '628123456789',
        subjectOrTemplate: 'booking_reminder_2h',
        params: { customerName: 'Siti' },
      });
    expect(waOverQuota.status).toBe(400);

    const outbox = await request(app.getHttpServer()).get('/v1/notifications/outbox');
    expect(outbox.body).toHaveLength(3);
  });
});
