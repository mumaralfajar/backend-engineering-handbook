// File: antrerapi-config/test/env-validation.spec.ts
import 'reflect-metadata';
import { describe, expect, it } from 'vitest';
import {
  bookingConfig,
  type BookingConfigValues,
} from '../src/config/booking.config.js';
import {
  envSchema,
  validateEnv,
  validateWithStandardSchema,
} from '../src/config/env.schema.js';

describe('Standard Schema v1 (Zod 4) & Typed Config Namespace', () => {
  it('memvalidasi input valid memakai Standard Schema v1 secara sinkron', () => {
    const parsed = validateWithStandardSchema(envSchema, {
      NODE_ENV: 'development',
      PORT: '4020',
      ANTRERAPI_PLATFORM_FEE_PCT: '7',
      ANTRERAPI_MIN_BOOKING_IDR: '75000',
      ANTRERAPI_WEBHOOK_SECRET: 'rahasia-lokal-16-karakter-aman',
    });

    expect(parsed.PORT).toBe(4020);
    expect(parsed.ANTRERAPI_PLATFORM_FEE_PCT).toBe(7);
    expect(parsed.ANTRERAPI_MIN_BOOKING_IDR).toBe('75000');
  });

  it('gagal cepat (fail-fast) ketika secret pendek atau HTTPS production tidak terpenuhi', () => {
    expect(() =>
      validateEnv({
        NODE_ENV: 'production',
        ANTRERAPI_WEBHOOK_SECRET: 'terlalu-pendek',
        ANTRERAPI_PUBLIC_ORIGIN: 'http://antrerapi.test',
      }),
    ).toThrowError(/ANTRERAPI_WEBHOOK_SECRET.*ANTRERAPI_PUBLIC_ORIGIN/);
  });

  it('memuat bookingConfig namespace dengan nilai bigint', () => {
    const prevSecret = process.env['ANTRERAPI_WEBHOOK_SECRET'];
    const prevFee = process.env['ANTRERAPI_PLATFORM_FEE_PCT'];
    const prevMin = process.env['ANTRERAPI_MIN_BOOKING_IDR'];

    process.env['ANTRERAPI_WEBHOOK_SECRET'] = 'test-secret-valid-min-16-chars';
    process.env['ANTRERAPI_PLATFORM_FEE_PCT'] = '10';
    process.env['ANTRERAPI_MIN_BOOKING_IDR'] = '100000';

    try {
      const cfg: BookingConfigValues = bookingConfig();
      expect(cfg.platformFeePct).toBe(10n);
      expect(cfg.minBookingIdr).toBe(100000n);
    } finally {
      if (prevSecret === undefined) delete process.env['ANTRERAPI_WEBHOOK_SECRET'];
      else process.env['ANTRERAPI_WEBHOOK_SECRET'] = prevSecret;

      if (prevFee === undefined) delete process.env['ANTRERAPI_PLATFORM_FEE_PCT'];
      else process.env['ANTRERAPI_PLATFORM_FEE_PCT'] = prevFee;

      if (prevMin === undefined) delete process.env['ANTRERAPI_MIN_BOOKING_IDR'];
      else process.env['ANTRERAPI_MIN_BOOKING_IDR'] = prevMin;
    }
  });
});
