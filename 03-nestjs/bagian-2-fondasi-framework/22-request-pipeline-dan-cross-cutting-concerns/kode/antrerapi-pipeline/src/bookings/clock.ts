// File: antrerapi-pipeline/src/bookings/clock.ts
export const CLOCK = Symbol('CLOCK');

export interface Clock {
  now(): Date;
  // Monotonic clock untuk mengukur durasi; tidak ikut lompat saat jam sistem dikoreksi.
  monotonicMs(): number;
}

export const SYSTEM_CLOCK: Clock = {
  now: () => new Date(),
  monotonicMs: () => performance.now(),
};
