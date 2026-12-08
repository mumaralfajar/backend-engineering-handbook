// File: antrerapi-config/src/config/booking.config.ts
import { registerAs } from '@nestjs/config';
import { validateEnv } from './env.schema.js';

export interface BookingConfigValues {
  readonly environment: 'development' | 'test' | 'production';
  readonly defaultTenantSlug: 'salon-melati' | 'studio-senja';
  readonly platformFeePct: bigint;
  readonly minBookingIdr: bigint;
}

export const bookingConfig = registerAs('booking', (): BookingConfigValues => {
  const parsed = validateEnv(process.env);
  return {
    environment: parsed.NODE_ENV,
    defaultTenantSlug: parsed.ANTRERAPI_DEFAULT_TENANT,
    platformFeePct: BigInt(parsed.ANTRERAPI_PLATFORM_FEE_PCT),
    minBookingIdr: BigInt(parsed.ANTRERAPI_MIN_BOOKING_IDR),
  };
});
