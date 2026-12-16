import { type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { JOB_CLOCK, JobQueueService } from '../src/job-queue.service.js';

describe('Modul 31 · Background Jobs & Scheduling (AntreRapi)', () => {
  let app: INestApplication;
  let queue: JobQueueService;
  let fakeNowMs = Date.parse('2026-12-10T09:00:00.000Z');

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(JOB_CLOCK)
      .useValue(() => new Date(fakeNowMs))
      .compile();

    app = moduleRef.createNestApplication();
    queue = moduleRef.get(JobQueueService);
    await app.init();
  });

  beforeEach(() => {
    queue.reset();
    fakeNowMs = Date.parse('2026-12-10T09:00:00.000Z');
  });

  afterAll(async () => {
    await app.close();
  });

  it('menjalankan delayed job hold DP tepat setelah clock maju 15 menit', async () => {
    await request(app.getHttpServer())
      .post('/v1/jobs/deposit-hold')
      .send({ bookingId: 'bkg-1', delayMs: 15 * 60 * 1000 });

    const beforeTick = await request(app.getHttpServer()).post('/v1/jobs/tick');
    expect(beforeTick.body.executed).toEqual([]);

    fakeNowMs += 15 * 60 * 1000;
    const afterTick = await request(app.getHttpServer()).post('/v1/jobs/tick');
    expect(afterTick.body.executed).toEqual(['hold:bkg-1']);
  });

  it('membatalkan delayed job pengingat lama saat reschedule sehingga tidak dieksekusi', async () => {
    await request(app.getHttpServer())
      .post('/v1/jobs/reminders')
      .send({ bookingId: 'bkg-2', delayMs: 60_000 });

    const del = await request(app.getHttpServer()).delete('/v1/jobs/reminder:bkg-2');
    expect(del.body.cancelled).toBe(true);

    fakeNowMs += 120_000;
    const tick = await request(app.getHttpServer()).post('/v1/jobs/tick');
    expect(tick.body.executed).toEqual([]);
  });

  it('melakukan retry dengan exponential backoff lalu memindahkan job ke DLQ saat percobaan habis', async () => {
    await request(app.getHttpServer())
      .post('/v1/jobs/reminders')
      .send({ bookingId: 'bkg-fail', delayMs: 0, simulateFail: true, maxAttempts: 3 });

    const t1 = await request(app.getHttpServer()).post('/v1/jobs/tick');
    expect(t1.body.retried).toEqual(['reminder:bkg-fail']);

    fakeNowMs += 1000; // backoff attempt 1 = 1000ms
    const t2 = await request(app.getHttpServer()).post('/v1/jobs/tick');
    expect(t2.body.retried).toEqual(['reminder:bkg-fail']);

    fakeNowMs += 2000; // backoff attempt 2 = 2000ms -> attempt ke-3 gagal -> DLQ
    const t3 = await request(app.getHttpServer()).post('/v1/jobs/tick');
    expect(t3.body.movedToDlq).toEqual(['reminder:bkg-fail']);

    const summary = await request(app.getHttpServer()).get('/v1/jobs/summary');
    expect(summary.body.dlq).toHaveLength(1);
    expect(summary.body.dlq[0].id).toBe('reminder:bkg-fail');
  });
});
