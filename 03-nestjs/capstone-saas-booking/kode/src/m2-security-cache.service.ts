import { ForbiddenException, HttpException, HttpStatus, Inject, Injectable } from '@nestjs/common';
import { createHmac, randomUUID } from 'node:crypto';
import { M2_CLOCK, type M2ClockFn } from './m2-clock.token.js';

export interface M2AuditEntry {
  readonly id: string;
  readonly tenantId: string;
  readonly actorId: string;
  readonly action: string;
  readonly before: Record<string, unknown>;
  readonly after: Record<string, unknown>;
}

@Injectable()
export class M2SecurityCacheService {
  private readonly widgetOrigins = new Map<string, string[]>([
    ['wk_melati', ['https://salonmelati.co.id']],
  ]);
  private readonly rateCounters = new Map<string, { count: number; resetAtMs: number }>();
  private readonly audits: M2AuditEntry[] = [];
  private readonly cache = new Map<string, { slots: string[]; expiresAtMs: number }>();
  private availabilityComputeCount = 0;

  constructor(@Inject(M2_CLOCK) private readonly clock: M2ClockFn) {}

  checkWidgetAccess(apiKey: string, origin: string | undefined, tenantId: string): { remaining: number } {
    const allowed = this.widgetOrigins.get(apiKey);
    if (!allowed || !origin || !allowed.includes(origin)) {
      throw new ForbiddenException('Origin tidak terdaftar pada allowedOrigins widget.');
    }
    const now = this.clock().getTime();
    const entry = this.rateCounters.get(tenantId);
    if (!entry || now >= entry.resetAtMs) {
      this.rateCounters.set(tenantId, { count: 1, resetAtMs: now + 60_000 });
      return { remaining: 2 };
    }
    if (entry.count >= 3) {
      throw new HttpException(
        {
          type: 'https://antrerapi.test/errors/rate-limit',
          title: 'Too Many Requests',
          status: HttpStatus.TOO_MANY_REQUESTS,
          retryAfterSeconds: Math.max(1, Math.ceil((entry.resetAtMs - now) / 1000)),
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    entry.count += 1;
    return { remaining: 3 - entry.count };
  }

  getCachedAvailability(tenantId: string, date: string): { key: string; cache: 'HIT' | 'MISS'; slots: string[] } {
    const key = `t:${tenantId}:availability:${date}`;
    const now = this.clock().getTime();
    const existing = this.cache.get(key);
    if (existing && now < existing.expiresAtMs) {
      return { key, cache: 'HIT', slots: existing.slots };
    }
    this.availabilityComputeCount += 1;
    const slots = ['09:00', '10:00', '11:00'];
    this.cache.set(key, { slots, expiresAtMs: now + 60_000 });
    return { key, cache: 'MISS', slots };
  }

  invalidateAvailability(tenantId: string, date: string): boolean {
    return this.cache.delete(`t:${tenantId}:availability:${date}`);
  }

  recordAudit(tenantId: string, actorId: string, action: string, before: Record<string, unknown>, after: Record<string, unknown>) {
    const entry: M2AuditEntry = Object.freeze({
      id: randomUUID(),
      tenantId,
      actorId,
      action,
      before: Object.freeze({ ...before }),
      after: Object.freeze({ ...after }),
    });
    this.audits.push(entry);
    return entry;
  }

  listAudits(tenantId: string): readonly M2AuditEntry[] {
    return Object.freeze(this.audits.filter((a) => a.tenantId === tenantId));
  }

  createSignedExport(tenantId: string, customerId: string) {
    const key = `t/${tenantId}/exports/${customerId}.json`;
    const exp = Math.floor(this.clock().getTime() / 1000) + 86_400;
    const sig = createHmac('sha256', 'm2-storage-secret').update(`${key}:${exp}`).digest('hex');
    return { key, exp, sig };
  }

  verifySignedExport(key: string, exp: number, sig: string): boolean {
    const expected = createHmac('sha256', 'm2-storage-secret').update(`${key}:${exp}`).digest('hex');
    return sig === expected && Math.floor(this.clock().getTime() / 1000) <= exp;
  }

  getComputeCount(): number {
    return this.availabilityComputeCount;
  }
}
