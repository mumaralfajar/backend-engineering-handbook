import 'reflect-metadata';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { MonorepoGraphService } from '../src/monorepo-graph.service.js';

describe('MonorepoController & Workspace Graph (Modul 52)', () => {
  let app: INestApplication;
  let service: MonorepoGraphService;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
    service = moduleRef.get(MonorepoGraphService);
  });

  afterAll(async () => {
    await app.close();
  });

  it('menghitung affected apps dan memvalidasi kontrak envelope bersama', async () => {
    const graph = {
      'apps/api': ['libs/contracts', 'libs/domain-kit'],
      'apps/worker': ['libs/contracts'],
      'apps/billing-service': ['libs/domain-kit'],
      'libs/contracts': [],
      'libs/domain-kit': [],
    };

    const res = await request(app.getHttpServer())
      .post('/monorepo/affected')
      .send({ graph, changedPackages: ['libs/contracts'] });

    expect(res.status).toBe(201);
    expect(res.body).toEqual({
      violations: [],
      cycles: [],
      affectedApps: ['apps/api', 'apps/worker'],
    });

    const envRes = await request(app.getHttpServer())
      .post('/monorepo/envelope/validate')
      .send({
        eventId: '01JF8Z6Q4M9W2C7T5R3N1K0BXA',
        type: 'booking.confirmed',
        version: 1,
        tenantId: 't-1',
        occurredAt: '2026-12-10T02:15:00Z',
        payload: { bookingId: 'b-1' },
      });
    expect(envRes.status).toBe(201);
    expect(envRes.body.type).toBe('booking.confirmed');
  });

  it('mendeteksi pelanggaran layer dan circular dependency', () => {
    const badGraph = {
      'libs/contracts': ['apps/api', 'libs/domain-kit'],
      'libs/domain-kit': ['libs/contracts'],
      'apps/api': ['libs/contracts'],
    };
    expect(service.validateDependencyBoundaries(badGraph)).toHaveLength(1);
    expect(service.detectCycles(badGraph).length).toBeGreaterThan(0);
  });
});
