import {
  AckPolicy,
  jetstream,
  jetstreamManager,
  RetentionPolicy,
  type JetStreamClient,
  type JetStreamManager,
  type PubAck,
} from '@nats-io/jetstream';
import { connect, type NatsConnection } from '@nats-io/transport-node';
import type { ConsumerService } from './consumer.service.js';
import type { DomainEventEnvelope } from './outbox.service.js';

export const EVENTS_STREAM = 'ANTRERAPI_EVENTS';
export const DLQ_STREAM = 'ANTRERAPI_DLQ';

/**
 * Adapter NATS JetStream nyata untuk publish dengan msgID deduplication,
 * pull consumer durable dengan explicit ack, dan routing poison pill ke DLQ.
 */
export class NatsJetStreamRelay {
  private readonly encoder = new TextEncoder();
  private readonly decoder = new TextDecoder();

  private constructor(
    private readonly nc: NatsConnection,
    private readonly js: JetStreamClient,
    private readonly jsm: JetStreamManager,
  ) {}

  static async connect(natsUrl: string): Promise<NatsJetStreamRelay> {
    const nc = await connect({ servers: natsUrl });
    const js = jetstream(nc);
    const jsm = await jetstreamManager(nc);
    return new NatsJetStreamRelay(nc, js, jsm);
  }

  async ensureStreams(): Promise<void> {
    await this.upsertStream(EVENTS_STREAM, ['antrerapi.events.>']);
    await this.upsertStream(DLQ_STREAM, ['antrerapi.dlq.>']);
  }

  private async upsertStream(name: string, subjects: string[]): Promise<void> {
    try {
      await this.jsm.streams.info(name);
      await this.jsm.streams.purge(name);
    } catch {
      await this.jsm.streams.add({
        name,
        subjects,
        retention: RetentionPolicy.Limits,
        duplicate_window: 60_000_000_000, // 60s dalam nanodetik
      });
    }
  }

  async publishEvent(envelope: DomainEventEnvelope): Promise<PubAck> {
    const subject = `antrerapi.events.${envelope.type}`;
    const bytes = this.encoder.encode(JSON.stringify(envelope));
    return this.js.publish(subject, bytes, { msgID: envelope.eventId });
  }

  async consumeBatch(
    consumerName: string,
    handler: ConsumerService,
    maxMessages = 10,
  ): Promise<{ acked: number; termed: number }> {
    try {
      await this.jsm.consumers.info(EVENTS_STREAM, consumerName);
    } catch {
      await this.jsm.consumers.add(EVENTS_STREAM, {
        durable_name: consumerName,
        ack_policy: AckPolicy.Explicit,
        max_deliver: 3,
        filter_subject: 'antrerapi.events.>',
      });
    }

    const consumer = await this.js.consumers.get(EVENTS_STREAM, consumerName);
    const iter = await consumer.fetch({ max_messages: maxMessages, expires: 1_000 });

    let acked = 0;
    let termed = 0;

    for await (const msg of iter) {
      const envelope = JSON.parse(this.decoder.decode(msg.data)) as DomainEventEnvelope;
      const result = handler.handleEvent(envelope);
      if (result.status === 'DLQ') {
        const dlqSubject = `antrerapi.dlq.${envelope.type}`;
        const dlqPayload = this.encoder.encode(
          JSON.stringify({ envelope, reason: 'poison_pill', dlqAt: new Date().toISOString() }),
        );
        await this.js.publish(dlqSubject, dlqPayload, { msgID: `dlq:${envelope.eventId}` });
        msg.term('poison pill');
        termed += 1;
      } else {
        msg.ack();
        acked += 1;
      }
    }

    return { acked, termed };
  }

  async readDlqMessages(maxMessages = 10): Promise<Array<{ envelope: DomainEventEnvelope; reason: string }>> {
    const dlqConsumerName = 'dlq-inspector';
    try {
      await this.jsm.consumers.info(DLQ_STREAM, dlqConsumerName);
    } catch {
      await this.jsm.consumers.add(DLQ_STREAM, {
        durable_name: dlqConsumerName,
        ack_policy: AckPolicy.Explicit,
        filter_subject: 'antrerapi.dlq.>',
      });
    }

    const consumer = await this.js.consumers.get(DLQ_STREAM, dlqConsumerName);
    const iter = await consumer.fetch({ max_messages: maxMessages, expires: 1_000 });
    const items: Array<{ envelope: DomainEventEnvelope; reason: string }> = [];

    for await (const msg of iter) {
      items.push(JSON.parse(this.decoder.decode(msg.data)) as { envelope: DomainEventEnvelope; reason: string });
      msg.ack();
    }
    return items;
  }

  async close(): Promise<void> {
    await this.nc.drain();
  }
}
