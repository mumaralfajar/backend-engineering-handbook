import 'reflect-metadata';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { LegacyAclService } from '../src/legacy-acl.service.js';

describe('LegacyBridgeController & ACL (Modul 48)', () => {
  let app: INestApplication;
  let acl: LegacyAclService;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
    acl = moduleRef.get(LegacyAclService);
  });

  afterAll(async () => {
    await app.close();
  });

  it('menerjemahkan payload Express legacy ke domain bersih dan menjaga kontrak respons lama', async () => {
    const legacyInput = {
      kode_booking: 'BK-LAMA-01',
      slug_usaha: 'salon-melati',
      nominal_rp: 'Rp 85.000',
      tgl_jam: '17/08/2026 10:00',
      kode_status: 1 as const,
    };

    const res = await request(app.getHttpServer())
      .post('/api/legacy/bookings/translate')
      .send(legacyInput);

    expect(res.status).toBe(201);
    expect(res.body.domain).toEqual({
      bookingCode: 'BK-LAMA-01',
      tenantSlug: 'salon-melati',
      amountIdr: 85000,
      startsAtUtc: '2026-08-17T03:00:00.000Z',
      status: 'CONFIRMED',
    });
    expect(acl.checkParity(legacyInput, res.body.legacyContract)).toEqual([]);
  });

  it('mengalihkan trafik Strangler Fig per tenant dan menghormati global kill switch', async () => {
    const r1 = await request(app.getHttpServer()).get('/api/legacy/route/salon-melati');
    const r2 = await request(app.getHttpServer()).get('/api/legacy/route/kumis-rapi');
    expect(r1.body.target).toBe('nestjs-acl');
    expect(r2.body.target).toBe('express-legacy');

    acl.setGlobalKillSwitch(true);
    const r3 = await request(app.getHttpServer()).get('/api/legacy/route/salon-melati');
    expect(r3.body.target).toBe('express-legacy');
    acl.setGlobalKillSwitch(false);
  });

  it('membuka circuit breaker setelah 3 kegagalan dan memulihkan lewat HALF_OPEN', async () => {
    await expect(
      acl.callFlakyVendor(
        async () => {
          throw new Error('503');
        },
        { idempotent: true, maxRetries: 2, nowMs: 1000, cooldownMs: 5000 },
      ),
    ).rejects.toThrow('503');

    expect(acl.getBreakerState()).toBe('OPEN');

    await expect(
      acl.callFlakyVendor(async () => 'ok', { idempotent: true, maxRetries: 0, nowMs: 2000, cooldownMs: 5000 }),
    ).rejects.toThrow(/OPEN/);

    const recovered = await acl.callFlakyVendor(async () => 'ok', {
      idempotent: true,
      maxRetries: 0,
      nowMs: 7000,
      cooldownMs: 5000,
    });
    expect(recovered).toBe('ok');
    expect(acl.getBreakerState()).toBe('CLOSED');
  });
});
