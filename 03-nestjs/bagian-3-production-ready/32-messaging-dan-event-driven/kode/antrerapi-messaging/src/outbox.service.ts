import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';

export interface DomainEventEnvelope {
  eventId: string;
  type: 'booking.confirmed' | 'booking.rescheduled' | 'booking.cancelled';
  version: number;
  tenantId: string;
  occurredAt: string;
  payload: Record<string, unknown>;
}

export interface OutboxRecord {
  id: string;
  envelope: DomainEventEnvelope;
  status: 'PENDING' | 'PUBLISHED';
}

/**
 * Offline in-memory mock untuk unit/E2E test tanpa broker NATS eksternal.
 * Untuk adapter JetStream nyata, gunakan NatsJetStreamRelay di nats-jetstream.adapter.ts.
 */
@Injectable()
export class OutboxService {
  private readonly bookings = new Map<string, { id: string; tenantId: string; customerName: string }>();
  private readonly outbox: OutboxRecord[] = [];

  createBookingWithOutbox(tenantId: string, customerName: string) {
    const bookingId = `bkg_${randomUUID().slice(0, 8)}`;
    const eventId = `evt_${randomUUID().slice(0, 12)}`;

    const booking = { id: bookingId, tenantId, customerName };
    this.bookings.set(bookingId, booking);

    const record: OutboxRecord = {
      id: eventId,
      status: 'PENDING',
      envelope: {
        eventId,
        type: 'booking.confirmed',
        version: 1,
        tenantId,
        occurredAt: new Date().toISOString(),
        payload: { bookingId, customerName },
      },
    };
    this.outbox.push(record);

    return { booking, eventId };
  }

  relayPending(deliver: (env: DomainEventEnvelope) => void): number {
    let relayed = 0;
    for (const row of this.outbox) {
      if (row.status === 'PENDING') {
        deliver(row.envelope);
        row.status = 'PUBLISHED';
        relayed += 1;
      }
    }
    return relayed;
  }

  reset(): void {
    this.bookings.clear();
    this.outbox.length = 0;
  }
}
