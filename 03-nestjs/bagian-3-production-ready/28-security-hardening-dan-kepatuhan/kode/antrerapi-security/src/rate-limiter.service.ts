import { Inject, Injectable } from '@nestjs/common';

export const SECURITY_CLOCK = Symbol('SECURITY_CLOCK');

interface WindowCounter {
  count: number;
  resetAtMs: number;
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

@Injectable()
export class RateLimiterService {
  private readonly windows = new Map<string, WindowCounter>();

  constructor(@Inject(SECURITY_CLOCK) private readonly clock: () => Date) {}

  consume(tenantKey: string, limit: number, windowMs: number): RateLimitResult {
    const now = this.clock().getTime();
    const existing = this.windows.get(tenantKey);

    if (!existing || now >= existing.resetAtMs) {
      const resetAtMs = now + windowMs;
      this.windows.set(tenantKey, { count: 1, resetAtMs });
      return {
        allowed: true,
        remaining: Math.max(0, limit - 1),
        retryAfterSeconds: 0,
      };
    }

    if (existing.count >= limit) {
      const retryAfterSeconds = Math.max(1, Math.ceil((existing.resetAtMs - now) / 1000));
      return {
        allowed: false,
        remaining: 0,
        retryAfterSeconds,
      };
    }

    existing.count += 1;
    return {
      allowed: true,
      remaining: Math.max(0, limit - existing.count),
      retryAfterSeconds: 0,
    };
  }
}
