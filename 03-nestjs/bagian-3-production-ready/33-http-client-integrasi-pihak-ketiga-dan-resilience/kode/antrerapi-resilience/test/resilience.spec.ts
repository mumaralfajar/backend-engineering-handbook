import { type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { createHash } from 'node:crypto';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { HTTP_TRANSPORT, RESILIENCE_CLOCK, ResilientClientService } from '../src/resilient-client.service.js';
import { WebhookService } from '../src/webhook.service.js';

describe('Modul 33 · HTTP Client & Resilience (AntreRapi)', () => {
  let app: INestApplication;
  let client: ResilientClientService;
  let webhook: WebhookService;
  let fakeNowMs = Date.parse('2026-12-10T10:00:00.000Z');
  const transportMock = vi.fn();

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(HTTP_TRANSPORT)
      .useValue(transportMock)
      .overrideProvider(RESILIENCE_CLOCK)
      .useValue(() => new Date(fakeNowMs))
      .compile();

    app = moduleRef.createNestApplication();
    client = moduleRef.get(ResilientClientService);
    webhook = moduleRef.get(WebhookService);
    await app.init();
  });

  beforeEach(() => {
    client.reset();
    webhook.reset();
    transportMock.mockReset();
    fakeNowMs = Date.parse('2026-12-10T10:00:00.000Z');
  });

  afterAll(async () => {
    await app.close();
  });

  it('melakukan retry pada 503 dan berhasil di percobaan ke-3, tetapi tidak me-retry 400', async () => {
    transportMock
      .mockResolvedValueOnce({ status: 503, body: {} })
      .mockResolvedValueOnce({ status: 503, body: {} })
      .mockResolvedValueOnce({ status: 200, body: { redirectUrl: 'https://pay.test/snap/1' } });

    const ok = await request(app.getHttpServer())
      .post('/v1/payments/charge')
      .send({ orderId: 'ORD-1' });
    expect(ok.status).toBe(201);
    expect(transportMock).toHaveBeenCalledTimes(3);

    transportMock.mockReset();
    transportMock.mockResolvedValue({ status: 400, body: {} });
    const bad = await request(app.getHttpServer())
      .post('/v1/payments/charge')
      .send({ orderId: 'ORD-BAD' });
    expect(bad.status).toBe(400);
    expect(transportMock).toHaveBeenCalledTimes(1);
  });

  it('membuka circuit breaker setelah kegagalan beruntun lalu memutus cepat sebelum cooldown habis', async () => {
    transportMock.mockResolvedValue({ status: 503, body: {} });

    for (let i = 0; i < 3; i += 1) {
      const res = await request(app.getHttpServer())
        .post('/v1/payments/charge')
        .send({ orderId: `ORD-FAIL-${i}` });
      expect(res.status).toBe(503);
    }

    const stateRes = await request(app.getHttpServer()).get('/v1/payments/circuit-state');
    expect(stateRes.body.state).toBe('OPEN');

    // Saat OPEN, transport tidak boleh dipanggil lagi
    transportMock.mockClear();
    const fastFail = await request(app.getHttpServer())
      .post('/v1/payments/charge')
      .send({ orderId: 'ORD-FAST-FAIL' });
    expect(fastFail.status).toBe(503);
    expect(transportMock).not.toHaveBeenCalled();

    // Setelah cooldown 30 detik -> HALF_OPEN -> sukses menutup kembali circuit
    fakeNowMs += 31_000;
    transportMock.mockResolvedValueOnce({ status: 200, body: { ok: true } });
    const recovered = await request(app.getHttpServer())
      .post('/v1/payments/charge')
      .send({ orderId: 'ORD-RECOVER' });
    expect(recovered.status).toBe(201);

    const closedState = await request(app.getHttpServer()).get('/v1/payments/circuit-state');
    expect(closedState.body.state).toBe('CLOSED');
  });

  it('menolak webhook signature salah (401) dan memproses webhook valid duplikat 3x tepat 1 kali', async () => {
    const serverKey = 'SB-Mid-server-local-test';
    const validSig = createHash('sha512')
      .update(`ORD-9920056000.00${serverKey}`)
      .digest('hex');

    const badWebhook = await request(app.getHttpServer())
      .post('/v1/payments/webhooks/payment')
      .send({
        order_id: 'ORD-99',
        status_code: '200',
        gross_amount: '56000.00',
        transaction_status: 'settlement',
        signature_key: 'invalid-sig',
      });
    expect(badWebhook.status).toBe(401);

    for (let i = 0; i < 3; i += 1) {
      const okWebhook = await request(app.getHttpServer())
        .post('/v1/payments/webhooks/payment')
        .send({
          order_id: 'ORD-99',
          status_code: '200',
          gross_amount: '56000.00',
          transaction_status: 'settlement',
          signature_key: validSig,
        });
      expect(okWebhook.status).toBe(200);
      expect(okWebhook.body.duplicate).toBe(i > 0);
    }

    const summary = await request(app.getHttpServer()).get('/v1/payments/orders/ORD-99');
    expect(summary.body.status).toBe('PAID');
    expect(summary.body.transitions).toBe(1);
  });
});
