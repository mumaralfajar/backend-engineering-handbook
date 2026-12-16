import { Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import { createHash, randomUUID, timingSafeEqual } from 'node:crypto';
import { M2_CLOCK, type M2ClockFn } from './m2-clock.token.js';

@Injectable()
export class M2AsyncIntegrationService {
  private readonly jobs = new Map<string, { id: string; runAtMs: number; status: 'DELAYED' | 'DONE' }>();
  private readonly outbox: Array<{ eventId: string; type: string; tenantId: string; published: boolean }> = [];
  private readonly processedEvents = new Set<string>();
  private readonly activityLogs: Array<{ eventId: string; type: string; tenantId: string }> = [];
  private readonly webhookKeys = new Set<string>();
  private readonly webhookTransitions = new Map<string, number>();
  private readonly notifications: Array<{ channel: string; template: string; to: string }> = [];

  constructor(@Inject(M2_CLOCK) private readonly clock: M2ClockFn) {}

  scheduleJob(id: string, delayMs: number) {
    const job = { id, runAtMs: this.clock().getTime() + delayMs, status: 'DELAYED' as const };
    this.jobs.set(id, job);
    return job;
  }

  cancelJob(id: string): boolean {
    return this.jobs.delete(id);
  }

  tickJobs(): string[] {
    const now = this.clock().getTime();
    const ran: string[] = [];
    for (const job of this.jobs.values()) {
      if (job.status === 'DELAYED' && job.runAtMs <= now) {
        job.status = 'DONE';
        ran.push(job.id);
      }
    }
    return ran;
  }

  emitOutbox(tenantId: string, type: 'booking.confirmed' | 'booking.rescheduled' | 'booking.cancelled') {
    const eventId = `evt_${randomUUID().slice(0, 8)}`;
    this.outbox.push({ eventId, type, tenantId, published: false });
    return eventId;
  }

  relayAndConsume(): number {
    let count = 0;
    for (const row of this.outbox) {
      if (!row.published) {
        row.published = true;
        if (!this.processedEvents.has(row.eventId)) {
          this.processedEvents.add(row.eventId);
          this.activityLogs.push({ eventId: row.eventId, type: row.type, tenantId: row.tenantId });
          count += 1;
        }
      }
    }
    return count;
  }

  handleGatewayWebhook(payload: {
    order_id: string;
    status_code: string;
    gross_amount: string;
    transaction_status: string;
    signature_key: string;
  }) {
    const expected = createHash('sha512')
      .update(`${payload.order_id}${payload.status_code}${payload.gross_amount}SB-Mid-capstone`)
      .digest('hex');
    const a = Buffer.from(payload.signature_key, 'utf8');
    const b = Buffer.from(expected, 'utf8');
    if (a.length !== b.length || !timingSafeEqual(a, b)) {
      throw new UnauthorizedException('Signature webhook tidak valid.');
    }
    const key = `${payload.order_id}:${payload.transaction_status}`;
    if (this.webhookKeys.has(key)) {
      return { duplicate: true, transitions: this.webhookTransitions.get(payload.order_id) ?? 0 };
    }
    this.webhookKeys.add(key);
    const nextCount = (this.webhookTransitions.get(payload.order_id) ?? 0) + 1;
    this.webhookTransitions.set(payload.order_id, nextCount);
    return { duplicate: false, transitions: nextCount };
  }

  sendNotification(channel: 'EMAIL' | 'WHATSAPP', template: string, to: string) {
    const msg = { channel, template, to };
    this.notifications.push(msg);
    return msg;
  }

  getSnapshot() {
    return {
      activityLogs: [...this.activityLogs],
      notifications: [...this.notifications],
    };
  }
}
