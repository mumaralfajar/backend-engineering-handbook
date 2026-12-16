import 'reflect-metadata';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { PerfService } from '../src/perf.service.js';

describe('Modul 41 · Performance, Indexing & Bounded Cache', () => {
  it('menghitung persentil p50/p95/p99 dan endpoint availability terindeks', async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    const app = moduleRef.createNestApplication();
    await app.init();

    const avail = await request(app.getHttpServer()).get('/v1/perf/availability').expect(200);
    expect(avail.body.available).toEqual(['09:00', '11:00', '14:00']);

    const bench = await request(app.getHttpServer())
      .post('/v1/perf/benchmark')
      .send({ samplesMs: [10, 20, 30, 40, 50, 60, 70, 80, 90, 200] })
      .expect(201);
    expect(bench.body.p50).toBe(50);
    expect(bench.body.p95).toBe(200);

    await app.close();
  }, 15_000);

  it('memangkas operasi lookup slot dan menjaga bounded LRU anti-memory-leak', () => {
    const perf = new PerfService();
    const slots = Array.from({ length: 100 }, (_, i) => `slot-${i}`);
    const booked = Array.from({ length: 50 }, (_, i) => `slot-${i * 2}`);

    const naive = perf.findAvailableNaive(slots, booked);
    const indexed = perf.findAvailableIndexed(slots, booked);
    expect(indexed.available).toEqual(naive.available);
    expect(indexed.ops).toBeLessThan(naive.ops);

    perf.putBoundedCache('k1', 'v1');
    perf.putBoundedCache('k2', 'v2');
    perf.putBoundedCache('k3', 'v3');
    expect(perf.putBoundedCache('k4', 'v4')).toBe(3);
    expect(perf.hasCacheKey('k1')).toBe(false);
    expect(perf.hasCacheKey('k4')).toBe(true);
  });
});
