import { Injectable } from '@nestjs/common';
import type { DomainEventEnvelope } from './outbox.service.js';

export interface ActivityLogEntry {
  eventId: string;
  tenantId: string;
  summary: string;
}

export interface DlqEntry {
  eventId: string;
  type: string;
  reason: string;
}

/**
 * Idempotent consumer & DLQ handler (dipakai baik oleh mock test maupun NatsJetStreamRelay).
 */
@Injectable()
export class ConsumerService {
  private readonly processedIds = new Set<string>();
  private readonly activityLogs: ActivityLogEntry[] = [];
  private readonly dlq: DlqEntry[] = [];

  handleEvent(event: DomainEventEnvelope): { status: 'PROCESSED' | 'DUPLICATE_SKIPPED' | 'DLQ' } {
    if (this.processedIds.has(event.eventId)) {
      return { status: 'DUPLICATE_SKIPPED' };
    }

    if (event.payload.poison === true) {
      this.dlq.push({
        eventId: event.eventId,
        type: event.type,
        reason: 'Payload ditandai poison pill',
      });
      return { status: 'DLQ' };
    }

    this.processedIds.add(event.eventId);
    this.activityLogs.push({
      eventId: event.eventId,
      tenantId: event.tenantId,
      summary: `${event.type} untuk booking ${String(event.payload.bookingId ?? '-')}`,
    });

    return { status: 'PROCESSED' };
  }

  listActivityLogs(): ActivityLogEntry[] {
    return [...this.activityLogs];
  }

  listDlq(): DlqEntry[] {
    return [...this.dlq];
  }

  reset(): void {
    this.processedIds.clear();
    this.activityLogs.length = 0;
    this.dlq.length = 0;
  }
}
