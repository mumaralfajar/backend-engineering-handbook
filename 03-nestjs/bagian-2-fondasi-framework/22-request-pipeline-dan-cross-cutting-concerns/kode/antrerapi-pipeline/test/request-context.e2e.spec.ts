// File: antrerapi-pipeline/test/request-context.e2e.spec.ts
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { NOTIFICATION_SENDER } from '../src/bookings/booking-notifier.js';
import { createTestApp } from './test-app.js';

describe('Konteks request di AsyncLocalStorage', () => {
  it('memberi setiap panggilan keluar ID dan tenant milik request-nya sendiri', async () => {
    const sent = new Map<string, Record<string, string>>();
    const ctx = await createTestApp((builder) =>
      builder.overrideProvider(NOTIFICATION_SENDER).useValue(
        async (path: string, headers: Record<string, string>) => {
          await new Promise((resolve) => setImmediate(resolve));
          sent.set(path, headers);
        },
      ),
    );
    const ids = Array.from({ length: 20 }, (_, i) => `context-${String(i).padStart(4, '0')}`);
    const tenantOf = (i: number) => (i % 2 === 0 ? 'salon-melati' : 'studio-senja');

    try {
      const responses = await Promise.all(
        ids.map((id, i) =>
          request(ctx.app.getHttpServer())
            .post('/bookings')
            .set('X-Tenant', tenantOf(i))
            .set('X-Request-Id', id)
            .send({
              customerName: 'Rani Puspita',
              serviceCode: 'CUT-BASIC',
              startsAt: '2026-12-16T10:00:00+07:00',
            })
            .expect(201),
        ),
      );

      expect(sent.size).toBe(20);
      responses.forEach((res, i) => {
        expect(sent.get(`/notifications/bookings/${res.body.id}`)).toEqual({
          'X-Request-Id': ids[i],
          'X-Tenant': tenantOf(i),
        });
      });
    } finally {
      await ctx.app.close();
    }
  });
});
