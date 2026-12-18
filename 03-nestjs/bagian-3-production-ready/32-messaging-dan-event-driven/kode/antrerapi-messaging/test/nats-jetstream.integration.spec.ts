import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { ConsumerService } from '../src/consumer.service.js';
import { NatsJetStreamRelay } from '../src/nats-jetstream.adapter.js';
import type { DomainEventEnvelope } from '../src/outbox.service.js';

const natsUrl = process.env.NATS_URL;

describe.runIf(Boolean(natsUrl))('Modul 32 · NATS JetStream Integration (AntreRapi)', () => {
  let relay: NatsJetStreamRelay;
  let consumer: ConsumerService;

  beforeAll(async () => {
    relay = await NatsJetStreamRelay.connect(natsUrl!);
    consumer = new ConsumerService();
  });

  beforeEach(async () => {
    consumer.reset();
    await relay.ensureStreams();
  });

  afterAll(async () => {
    await relay.close();
  });

  it('mendeduplikasi publish dengan msgID yang sama dan meneruskan poison pill ke ANTRERAPI_DLQ', async () => {
    const valid: DomainEventEnvelope = {
      eventId: 'evt-nats-001',
      type: 'booking.confirmed',
      version: 1,
      tenantId: 'salon-melati',
      occurredAt: '2026-12-10T08:00:00.000Z',
      payload: { bookingId: 'bkg_001', customerName: 'Siti' },
    };

    const ack1 = await relay.publishEvent(valid);
    const ack2 = await relay.publishEvent(valid);
    expect(ack1.duplicate).toBe(false);
    expect(ack2.duplicate).toBe(true);

    const poison: DomainEventEnvelope = {
      eventId: 'evt-nats-poison',
      type: 'booking.confirmed',
      version: 1,
      tenantId: 'salon-melati',
      occurredAt: '2026-12-10T08:01:00.000Z',
      payload: { bookingId: 'bkg_002', poison: true },
    };
    await relay.publishEvent(poison);

    const batch = await relay.consumeBatch('antrerapi-audit-worker', consumer, 10);
    expect(batch.acked).toBe(1);
    expect(batch.termed).toBe(1);
    expect(consumer.listActivityLogs()).toHaveLength(1);
    expect(consumer.listDlq()).toHaveLength(1);

    const dlqItems = await relay.readDlqMessages(10);
    expect(dlqItems).toHaveLength(1);
    expect(dlqItems[0]?.envelope.eventId).toBe('evt-nats-poison');
    expect(dlqItems[0]?.reason).toBe('poison_pill');
  });
});
