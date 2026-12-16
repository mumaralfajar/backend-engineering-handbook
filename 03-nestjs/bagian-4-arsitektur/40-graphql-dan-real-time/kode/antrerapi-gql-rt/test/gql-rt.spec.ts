import 'reflect-metadata';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { GqlRtService } from '../src/gql-rt.service.js';

describe('Modul 40 · GraphQL DataLoader & Real-Time Multi-Instance', () => {
  it('mengambil 50 booking dashboard dalam <= 4 query menggunakan DataLoader', async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    const app = moduleRef.createNestApplication();
    await app.init();

    const res = await request(app.getHttpServer()).post('/graphql').send({ count: 50 }).expect(201);
    expect(res.body.rows).toHaveLength(50);
    expect(res.body.sqlQueryCount).toBeLessThanOrEqual(4);

    await app.close();
  }, 15_000);

  it('menegakkan token WebSocket dan isolasi room tenant:{tenantId} lintas instance', async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    const svc = moduleRef.get(GqlRtService);

    expect(() => svc.connectSocket('c-unauth', 'pod-1', undefined)).toThrow();
    expect(svc.connectSocket('c-a1', 'pod-1', 'token:ten-a').room).toBe('tenant:ten-a');
    expect(svc.connectSocket('c-a2', 'pod-2', 'token:ten-a').room).toBe('tenant:ten-a');
    expect(svc.connectSocket('c-b1', 'pod-2', 'token:ten-b').room).toBe('tenant:ten-b');

    const sent = svc.broadcastToTenantRoom('ten-a', 'booking.confirmed:bk-99');
    expect(sent.deliveredClients).toBe(2);
    expect(svc.getClientMessages('c-a1')).toEqual(['booking.confirmed:bk-99']);
    expect(svc.getClientMessages('c-a2')).toEqual(['booking.confirmed:bk-99']);
    expect(svc.getClientMessages('c-b1')).toEqual([]);
  });
});
