// File: antrerapi-di/test/di.e2e.spec.ts
import 'reflect-metadata';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { LifecycleTrackerService } from '../src/scope/scope.module.js';
import { CLOCK_TOKEN } from '../src/tokens.js';

describe('AntreRapi DI HTTP & Lifecycle (E2E)', () => {
  it('memverifikasi policy bigint, useExisting, scope REQUEST, dan OnModuleDestroy', async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(CLOCK_TOKEN)
      .useValue({ now: () => new Date('2026-12-08T10:00:00.000Z') })
      .compile();

    const app = moduleRef.createNestApplication();
    app.enableShutdownHooks();
    await app.init();

    const httpServer = app.getHttpServer();

    const policyRes = await request(httpServer)
      .get('/api/v1/di/policy?tenant=salon-melati&basePriceIdr=150000')
      .expect(200);

    expect(policyRes.body).toEqual({
      tenantSlug: 'salon-melati',
      timeZone: 'Asia/Jakarta',
      environmentLabel: 'AntreRapi Gateway (Dynamic Async)',
      basePriceIdr: '150000',
      feeIdr: '7500',
      totalPriceIdr: '157500',
      calculatedAtUtc: '2026-12-08T10:00:00.000Z',
    });

    const notifyRes = await request(httpServer)
      .get('/api/v1/di/notify?tenant=studio-senja')
      .expect(200);

    expect(notifyRes.body.channel).toBe('sms-gateway');
    expect(notifyRes.body.sameInstanceAsAlias).toBe(true);
    expect(notifyRes.body.receipt).toContain('[studio-senja]');

    const scope1 = await request(httpServer).get('/api/v1/di/scopes').expect(200);
    const scope2 = await request(httpServer).get('/api/v1/di/scopes').expect(200);

    expect(scope1.body.singletonHits).toBe(1);
    expect(scope2.body.singletonHits).toBe(2);
    expect(scope1.body.requestTraceId).not.toBe(scope2.body.requestTraceId);
    expect(scope1.body.controllerTransientId).not.toBe(scope1.body.serviceTransientId);
    expect(scope1.body.lifecycleEvents).toEqual(['INIT']);

    const tracker = moduleRef.get(LifecycleTrackerService);
    await app.close();
    expect(tracker.snapshot()).toEqual(['INIT', 'DESTROY']);
  });
});
