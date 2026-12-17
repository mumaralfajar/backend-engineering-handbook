import 'reflect-metadata';
import { createHash, createHmac } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { PaymentGatewayIntegrationService } from '../src/payment-gateway.service.js';

describe('IndoIntegrationController (Modul 47)', () => {
  let app: INestApplication;
  let service: PaymentGatewayIntegrationService;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication({ rawBody: true });
    await app.init();
    service = moduleRef.get(PaymentGatewayIntegrationService);
  });

  afterAll(async () => {
    await app.close();
  });

  it('menolak header x-server-key palsu dari caller dan menjaga fraud_status challenge tetap PENDING', async () => {
    const attackerKey = 'attacker-forged-secret';
    const forgedSig = createHash('sha512')
      .update(`INV-FORGED-120056000.00${attackerKey}`, 'utf8')
      .digest('hex');

    const forgedRes = await request(app.getHttpServer())
      .post('/webhooks/midtrans')
      .set('x-server-key', attackerKey)
      .send({
        order_id: 'INV-FORGED-1',
        status_code: '200',
        gross_amount: '56000.00',
        transaction_status: 'settlement',
        signature_key: forgedSig,
      });
    expect(forgedRes.status).toBe(401);

    const serverKey = 'midtrans-sandbox-secret';
    const challengeSig = createHash('sha512')
      .update(`INV-CHAL-120056000.00${serverKey}`, 'utf8')
      .digest('hex');
    const challengeRes = await request(app.getHttpServer())
      .post('/webhooks/midtrans')
      .send({
        order_id: 'INV-CHAL-1',
        status_code: '200',
        gross_amount: '56000.00',
        transaction_status: 'capture',
        fraud_status: 'challenge',
        signature_key: challengeSig,
      });
    expect(challengeRes.status).toBe(200);
    expect(challengeRes.body).toMatchObject({ orderId: 'INV-CHAL-1', status: 'PENDING', applied: true });
  });

  it('memverifikasi webhook Midtrans SHA-512 dan menolak transisi mundur EXPIRED setelah PAID', async () => {
    const serverKey = 'midtrans-sandbox-secret';
    const sigPaid = createHash('sha512')
      .update(`INV-M47-0120056000.00${serverKey}`, 'utf8')
      .digest('hex');

    const resPaid = await request(app.getHttpServer())
      .post('/webhooks/midtrans')
      .send({
        order_id: 'INV-M47-01',
        status_code: '200',
        gross_amount: '56000.00',
        transaction_status: 'settlement',
        signature_key: sigPaid,
      });

    expect(resPaid.status).toBe(200);
    expect(resPaid.body).toMatchObject({ orderId: 'INV-M47-01', status: 'PAID', applied: true });

    const sigExpired = createHash('sha512')
      .update(`INV-M47-0120256000.00${serverKey}`, 'utf8')
      .digest('hex');

    const resExpired = await request(app.getHttpServer())
      .post('/webhooks/midtrans')
      .send({
        order_id: 'INV-M47-01',
        status_code: '202',
        gross_amount: '56000.00',
        transaction_status: 'expire',
        signature_key: sigExpired,
      });

    expect(resExpired.status).toBe(200);
    expect(resExpired.body).toMatchObject({ status: 'PAID', applied: false, ignoredOutOfOrder: true });
  });

  it('memverifikasi Xendit x-callback-token dan menolak token salah', async () => {
    const bad = await request(app.getHttpServer())
      .post('/webhooks/xendit')
      .set('x-callback-token', 'wrong-token')
      .send({ id: 'xnd-1', external_id: 'INV-X-01', status: 'PAID', amount: 85000 });
    expect(bad.status).toBe(401);

    const ok = await request(app.getHttpServer())
      .post('/webhooks/xendit')
      .set('x-callback-token', 'xendit-verify-secret')
      .send({ id: 'xnd-1', external_id: 'INV-X-01', status: 'PAID', amount: 85000 });
    expect(ok.status).toBe(200);
    expect(ok.body).toMatchObject({ orderId: 'INV-X-01', status: 'PAID', applied: true });
  });

  it('memverifikasi challenge GET, signature rawBody WhatsApp dengan spasi kustom, dan mengirim template utility', async () => {
    const challengeRes = await request(app.getHttpServer())
      .get('/webhooks/whatsapp')
      .query({ 'hub.mode': 'subscribe', 'hub.verify_token': 'wa-verify-token', 'hub.challenge': '998877' });
    expect(challengeRes.status).toBe(200);
    expect(challengeRes.text).toBe('998877');

    // Payload berformat spasi berbeda dari JSON.stringify untuk membuktikan verifikasi memakai req.rawBody
    const rawJson = '{\n  "object": "whatsapp_business_account",\n  "entry": []\n}';
    const hmac = createHmac('sha256', 'wa-app-secret')
      .update(Buffer.from(rawJson, 'utf8'))
      .digest('hex');

    const eventRes = await request(app.getHttpServer())
      .post('/webhooks/whatsapp')
      .set('Content-Type', 'application/json')
      .set('x-hub-signature-256', `sha256=${hmac}`)
      .send(rawJson);
    expect(eventRes.status).toBe(200);
    expect(eventRes.body).toEqual({ accepted: true });

    const tmpl = await request(app.getHttpServer())
      .post('/notifications/whatsapp/template')
      .send({
        phoneNumberId: 'pn-klinik-senja-01',
        to: '+6281200000011',
        templateName: 'booking_reminder_h1',
      });
    expect(tmpl.status).toBe(201);
    expect(tmpl.body).toMatchObject({ tenantSlug: 'klinik-senja', category: 'utility', status: 'sent' });

    const mail1 = service.sendTransactionalEmail('mail-1', 'budi@antrerapi.test', 'Booking Lunas');
    const mail2 = service.sendTransactionalEmail('mail-1', 'budi@antrerapi.test', 'Booking Lunas');
    expect(mail1.delivered).toBe(true);
    expect(mail2.deduplicated).toBe(true);
  });
});
