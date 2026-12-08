import 'reflect-metadata';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { LegacyVoucherController } from '../src/legacy-voucher.controller.js';

describe('Latihan 2 · ValidationPipe + class-validator', () => {
  it('menolak properti liar dengan forbidNonWhitelisted dan mengembalikan grouped error', async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [LegacyVoucherController],
    }).compile();

    const app = moduleRef.createNestApplication();
    await app.init();

    try {
      const res = await request(app.getHttpServer())
        .post('/vouchers')
        .send({
          voucherCode: 'INVALID',
          discountIdr: 500,
          adminFlag: true,
        });

      expect(res.status).toBe(400);
      expect(res.body.message).toBeDefined();

      const ok = await request(app.getHttpServer())
        .post('/vouchers')
        .send({
          voucherCode: 'VCR-2026',
          discountIdr: 50000,
        });
      expect(ok.status).toBe(201);
      expect(ok.body.voucherCode).toBe('VCR-2026');
    } finally {
      await app.close();
    }
  });
});
