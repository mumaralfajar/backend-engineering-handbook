// File: latihan-4/test/reminder-queue.spec.ts
import 'reflect-metadata';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { outgoingHeaders } from '../src/correlation.js';
import { ReminderQueue, SEND_REMINDER } from '../src/reminder-queue.js';
import { RemindersModule } from '../src/reminders.module.js';

describe('Latihan 4 · Correlation ID lewat antrean', () => {
  it('meneruskan ID dua request ke header panggilan keluar milik masing-masing', async () => {
    const sent = new Map<string, Record<string, string>>();
    const moduleRef = await Test.createTestingModule({ imports: [RemindersModule] })
      .overrideProvider(SEND_REMINDER)
      .useValue(async (bookingId: string, headers: Record<string, string>) => {
        sent.set(bookingId, headers);
      })
      .compile();
    const app = moduleRef.createNestApplication({ logger: false });
    await app.init();
    const queue = app.get(ReminderQueue);
    const schedule = (bookingId: string, requestId: string) =>
      request(app.getHttpServer())
        .post(`/bookings/${bookingId}/reminders`)
        .set('X-Request-Id', requestId)
        .expect(202);

    try {
      await Promise.all([schedule('BKG-1', 'request-A'), schedule('BKG-2', 'request-B')]);
      await vi.waitFor(() => expect(sent.size).toBe(2));

      expect(sent.get('BKG-1')).toEqual({ 'X-Request-Id': 'request-A' });
      expect(sent.get('BKG-2')).toEqual({ 'X-Request-Id': 'request-B' });
      // Consumer tidak mewarisi konteks request: nilainya dipulihkan dari payload.
      expect(queue.contextsBeforeRestore).toEqual([undefined, undefined]);
      expect(outgoingHeaders()).toEqual({});
      expect(() => queue.enqueue('BKG-3')).toThrow('konteks request');
    } finally {
      await app.close();
    }
  });
});
