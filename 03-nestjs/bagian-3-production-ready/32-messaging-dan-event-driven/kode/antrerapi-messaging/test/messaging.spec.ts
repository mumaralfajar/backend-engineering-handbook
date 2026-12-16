import { type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { ConsumerService } from '../src/consumer.service.js';
import { OutboxService } from '../src/outbox.service.js';

describe('Modul 32 · Messaging & Event-Driven (AntreRapi)', () => {
  let app: INestApplication;
  let outbox: OutboxService;
  let consumer: ConsumerService;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication();
    outbox = moduleRef.get(OutboxService);
    consumer = moduleRef.get(ConsumerService);
    await app.init();
  });

  beforeEach(() => {
    outbox.reset();
    consumer.reset();
  });

  afterAll(async () => {
    await app.close();
  });

  it('menulis outbox atomik lalu merelay ke consumer untuk mencatat activity log', async () => {
    const booked = await request(app.getHttpServer())
      .post('/v1/bookings')
      .set('x-tenant-slug', 'salon-melati')
      .send({ customerName: 'Siti' });
    expect(booked.status).toBe(201);

    // Sebelum relay -> activity log masih kosong
    const logsBefore = await request(app.getHttpServer()).get('/v1/activity-logs');
    expect(logsBefore.body).toHaveLength(0);

    // Relay 2 kali -> hanya 1 yang PENDING, sehingga activity log tepat 1
    const r1 = await request(app.getHttpServer()).post('/v1/outbox/relay');
    expect(r1.body.relayed).toBe(1);

    const r2 = await request(app.getHttpServer()).post('/v1/outbox/relay');
    expect(r2.body.relayed).toBe(0);

    const logsAfter = await request(app.getHttpServer()).get('/v1/activity-logs');
    expect(logsAfter.body).toHaveLength(1);
    expect(logsAfter.body[0].eventId).toBe(booked.body.eventId);
  });

  it('consumer idempotent mengabaikan pengiriman eventId sama berulang kali dan merutekan poison pill ke DLQ', async () => {
    const envelope = {
      eventId: 'evt-dup-123',
      type: 'booking.confirmed',
      version: 1,
      tenantId: 'salon-melati',
      occurredAt: '2026-12-10T10:00:00Z',
      payload: { bookingId: 'bkg-99' },
    };

    for (let i = 0; i < 3; i += 1) {
      await request(app.getHttpServer()).post('/v1/events/deliver').send(envelope);
    }

    const logs = await request(app.getHttpServer()).get('/v1/activity-logs');
    expect(logs.body).toHaveLength(1);

    const poisonRes = await request(app.getHttpServer())
      .post('/v1/events/deliver')
      .send({ ...envelope, eventId: 'evt-poison-1', payload: { poison: true } });
    expect(poisonRes.body.status).toBe('DLQ');

    const dlqRes = await request(app.getHttpServer()).get('/v1/dlq');
    expect(dlqRes.body).toHaveLength(1);
    expect(dlqRes.body[0].eventId).toBe('evt-poison-1');
  });
});
