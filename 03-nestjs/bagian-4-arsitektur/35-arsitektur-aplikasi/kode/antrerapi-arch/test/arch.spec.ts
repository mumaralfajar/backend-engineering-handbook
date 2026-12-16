import 'reflect-metadata';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { InMemoryBookingRepository, MidtransAclAdapter } from '../src/booking.ports.js';
import { CreateBookingUseCase } from '../src/booking.usecase.js';

describe('Modul 35 · Hexagonal Architecture & ACL', () => {
  it('menjalankan CreateBookingUseCase murni tanpa server HTTP', async () => {
    const repo = new InMemoryBookingRepository();
    const acl = new MidtransAclAdapter();
    const uc = new CreateBookingUseCase(repo, acl);

    const res = await uc.execute({ id: 'bk-101', tenantId: 'ten-a', amountIdr: 56000n });
    expect(res.rawGrossAmount).toBe('56000.00');
    expect(MidtransAclAdapter.fromGatewayAmount(res.rawGrossAmount)).toBe(56000n);
    const saved = await repo.findById('bk-101');
    expect(saved?.gatewayOrderId).toBe('INV-bk-101-A1');
  });

  it('menghubungkan port dan adapter via DI NestJS di HTTP endpoint', async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    const app = moduleRef.createNestApplication();
    await app.init();

    const res = await request(app.getHttpServer())
      .post('/v1/arch/bookings')
      .send({ id: 'bk-202', tenantId: 'ten-b', amountIdr: 150000 })
      .expect(201);

    expect(res.body.rawGrossAmount).toBe('150000.00');
    await app.close();
  }, 15_000);
});
