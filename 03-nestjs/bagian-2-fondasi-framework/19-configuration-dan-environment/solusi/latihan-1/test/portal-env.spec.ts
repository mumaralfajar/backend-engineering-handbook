import 'reflect-metadata';
import { describe, expect, it } from 'vitest';
import { validatePortalEnv } from '../src/portal-env.js';

describe('Latihan 1 — Standard Schema v1 (Zod 4)', () => {
  it('mengonversi PORT angka valid dan menolak key pendek secara sinkron', () => {
    const parsed = validatePortalEnv({
      APP_PORT: '8080',
      TENANT_TIMEZONE: 'Asia/Makassar',
      WEBHOOK_API_KEY: 'aman-minimal-dua-belas',
    });
    expect(parsed.APP_PORT).toBe(8080);
    expect(parsed.TENANT_TIMEZONE).toBe('Asia/Makassar');

    expect(() =>
      validatePortalEnv({
        APP_PORT: '80',
        WEBHOOK_API_KEY: 'pendek',
      }),
    ).toThrowError(/APP_PORT.*WEBHOOK_API_KEY/);
  });
});
