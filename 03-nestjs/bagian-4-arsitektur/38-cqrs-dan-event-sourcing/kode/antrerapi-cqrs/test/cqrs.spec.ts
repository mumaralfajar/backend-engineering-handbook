import 'reflect-metadata';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { CqrsService } from '../src/cqrs.service.js';

describe('Modul 38 · CQRS & Snapshot Replay', () => {
  it('memisahkan command side dan read model analitik per tenant secara idempoten', async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    const app = moduleRef.createNestApplication();
    await app.init();

    await request(app.getHttpServer())
      .post('/v1/commands/bookings')
      .send({ eventId: 'ev-1', bookingId: 'bk-1', tenantId: 'ten-a', amountIdr: 75000 })
      .expect(201);

    await request(app.getHttpServer())
      .post('/v1/commands/bookings/bk-1/complete')
      .send({ eventId: 'ev-2' })
      .expect(201);

    await request(app.getHttpServer())
      .post('/v1/commands/bookings/bk-1/complete')
      .send({ eventId: 'ev-2' })
      .expect(201);

    const dashA = await request(app.getHttpServer()).get('/v1/queries/dashboard/ten-a').expect(200);
    expect(dashA.body.bookingsToday).toBe(1);
    expect(dashA.body.completedCount).toBe(1);
    expect(dashA.body.revenueIdr).toBe(75000);

    const dashB = await request(app.getHttpServer()).get('/v1/queries/dashboard/ten-b').expect(200);
    expect(dashB.body.bookingsToday).toBe(0);

    await app.close();
  }, 15_000);

  it('memulihkan state dari snapshot ditambah event ekor', () => {
    const balance = CqrsService.replayWithSnapshot(
      { atSeq: 2, balance: 150000 },
      [
        { seq: 1, type: 'CREDIT', amount: 100000 },
        { seq: 2, type: 'CREDIT', amount: 50000 },
        { seq: 3, type: 'DEBIT', amount: 30000 },
        { seq: 4, type: 'CREDIT', amount: 80000 },
      ],
    );
    expect(balance).toBe(200000);
  });
});
