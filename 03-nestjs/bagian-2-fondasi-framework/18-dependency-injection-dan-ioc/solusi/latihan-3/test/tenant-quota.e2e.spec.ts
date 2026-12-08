import 'reflect-metadata';
import { Module } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { TenantQuotaModule } from '../src/tenant-quota.module.js';

const PLAN_LIMIT_TOKEN = Symbol('PLAN_LIMIT_TOKEN');

@Module({
  providers: [{ provide: PLAN_LIMIT_TOKEN, useValue: 1500 }],
  exports: [PLAN_LIMIT_TOKEN],
})
class PlanSettingsModule {}

describe('Latihan 3 — Dynamic Module forRoot & forRootAsync (E2E)', () => {
  it('forRoot mengirim kuota ke controller HTTP', async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        TenantQuotaModule.forRoot({
          tierName: 'starter',
          maxMonthlyBookings: 300,
        }),
      ],
    }).compile();

    const app = moduleRef.createNestApplication();
    await app.init();

    const res = await request(app.getHttpServer())
      .get('/api/v1/quota?tenant=salon-melati')
      .expect(200);

    expect(res.body).toEqual({
      tenantSlug: 'salon-melati',
      tierName: 'starter',
      maxMonthlyBookings: 300,
    });

    await app.close();
  });

  it('forRootAsync meng-inject token dari module lain melalui useFactory', async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        TenantQuotaModule.forRootAsync({
          imports: [PlanSettingsModule],
          inject: [PLAN_LIMIT_TOKEN],
          useFactory: (limit: number) => ({
            tierName: 'growth',
            maxMonthlyBookings: limit,
          }),
        }),
      ],
    }).compile();

    const app = moduleRef.createNestApplication();
    await app.init();

    const res = await request(app.getHttpServer())
      .get('/api/v1/quota?tenant=studio-senja')
      .expect(200);

    expect(res.body).toEqual({
      tenantSlug: 'studio-senja',
      tierName: 'growth',
      maxMonthlyBookings: 1500,
    });

    await app.close();
  });
});
