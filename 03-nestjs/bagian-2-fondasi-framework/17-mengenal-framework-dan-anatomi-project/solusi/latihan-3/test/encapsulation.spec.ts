import 'reflect-metadata';
import { Module } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import {
  CatalogService,
  DepositModule,
  DepositService,
} from '../src/deposit-encapsulation.module.js';

@Module({
  providers: [CatalogService],
})
class UnexportedCatalogModule {}

@Module({
  imports: [UnexportedCatalogModule],
  providers: [DepositService],
})
class BrokenImportModule {}

describe('Latihan 3 · Enkapsulasi Modul & DP BR-17', () => {
  it('menghitung DP kelipatan Rp1.000 ke atas ketika CatalogService di-export', async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [DepositModule],
    }).compile();

    const app = moduleRef.createNestApplication();
    await app.init();

    const res = await request(app.getHttpServer())
      .get('/api/v1/deposits/preview')
      .query({ serviceId: 'srv-cuci-spa' });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      serviceId: 'srv-cuci-spa',
      priceIdr: '185000',
      depositPercent: 30,
      depositIdr: '56000',
    });

    const kilat = await request(app.getHttpServer())
      .get('/api/v1/deposits/preview')
      .query({ serviceId: 'srv-kilat' });
    expect(kilat.status).toBe(200);
    expect(kilat.body.depositIdr).toBe('40000');

    await app.close();
  });

  it('menolak DI lintas modul jika provider tidak tercantum di exports', async () => {
    await expect(
      Test.createTestingModule({ imports: [BrokenImportModule] }).compile(),
    ).rejects.toThrow();
  });
});
