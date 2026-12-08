// File: antrerapi-di/src/tokens.ts
import type { InjectionToken, ModuleMetadata } from '@nestjs/common';

export const CLOCK_TOKEN = Symbol('CLOCK_TOKEN');
export const BOOKING_POLICY_TOKEN = Symbol('BOOKING_POLICY_TOKEN');
export const NOTIFIER_TOKEN = Symbol('NOTIFIER_TOKEN');
export const PRIMARY_NOTIFIER_ALIAS = Symbol('PRIMARY_NOTIFIER_ALIAS');
export const PORTAL_LABEL_TOKEN = Symbol('PORTAL_LABEL_TOKEN');
export const DELIVERY_FORMATTER_TOKEN = Symbol('DELIVERY_FORMATTER_TOKEN');

export interface Clock {
  now(): Date;
}

export interface BookingPolicy {
  environmentLabel: string;
  platformFeePct: bigint;
  minBookingIdr: bigint;
}

export interface Notifier {
  readonly channel: string;
  sendBookingNotice(tenantSlug: string, message: string): string;
}

export type DeliveryFormatter = (channel: string, body: string) => string;

export interface PolicyModuleAsyncOptions extends Pick<ModuleMetadata, 'imports'> {
  inject?: InjectionToken[];
  useFactory: (...args: any[]) => BookingPolicy | Promise<BookingPolicy>;
}
