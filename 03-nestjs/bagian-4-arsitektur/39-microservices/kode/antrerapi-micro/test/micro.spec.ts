import 'reflect-metadata';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';

describe('Modul 39 · Microservices Outbox Recovery & Saga', () => {
  it('tetap menerima request saat notification-service mati dan mengirim ulang saat pulih', async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    const app = moduleRef.createNestApplication();
    await app.init();

    await request(app.getHttpServer()).post('/v1/micro/notify/service-state').send({ online: false }).expect(201);

    const buffered = await request(app.getHttpServer())
      .post('/v1/micro/notify')
      .send({ id: 'ntf-1', message: 'Booking CONFIRMED' })
      .expect(201);
    expect(buffered.body.buffered).toBe(true);
    expect(buffered.body.deliveredCount).toBe(0);

    const recovered = await request(app.getHttpServer())
      .post('/v1/micro/notify/service-state')
      .send({ online: true })
      .expect(201);
    expect(recovered.body.flushed).toBe(1);

    const delivered = await request(app.getHttpServer()).get('/v1/micro/notify/delivered').expect(200);
    expect(delivered.body).toHaveLength(1);

    await app.close();
  }, 15_000);

  it('menjalankan Saga upgrade plan dengan kompensasi saat entitlement gagal', async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    const app = moduleRef.createNestApplication();
    await app.init();

    const ok = await request(app.getHttpServer())
      .post('/v1/micro/saga/upgrade')
      .send({ tenantId: 'ten-a', targetPlan: 'BUSINESS', simulateFail: false })
      .expect(201);
    expect(ok.body.status).toBe('COMPLETED');
    expect(ok.body.entitlementPlan).toBe('BUSINESS');

    const comp = await request(app.getHttpServer())
      .post('/v1/micro/saga/upgrade')
      .send({ tenantId: 'ten-b', targetPlan: 'BUSINESS', simulateFail: true })
      .expect(201);
    expect(comp.body.status).toBe('COMPENSATED');
    expect(comp.body.billingAction).toBe('REFUNDED_COMPENSATED');
    expect(comp.body.ownerNotified).toBe(true);

    await app.close();
  }, 15_000);
});
