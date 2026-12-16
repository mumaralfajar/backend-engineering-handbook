import { Body, Controller, Get, Inject, Post, Req } from '@nestjs/common';
import { z } from 'zod';
import { ConsumerService } from './consumer.service.js';
import { type DomainEventEnvelope, OutboxService } from './outbox.service.js';

const BookingSchema = z.object({
  customerName: z.string().min(1),
});

interface ReqHeaders {
  headers: Record<string, string | string[] | undefined>;
}

@Controller('v1')
export class MessagingController {
  constructor(
    @Inject(OutboxService) private readonly outbox: OutboxService,
    @Inject(ConsumerService) private readonly consumer: ConsumerService,
  ) {}

  @Post('bookings')
  createBooking(@Body() body: unknown, @Req() req: ReqHeaders) {
    const parsed = BookingSchema.parse(body);
    const rawTenant = req.headers['x-tenant-slug'] ?? 'salon-melati';
    const tenantId = Array.isArray(rawTenant) ? rawTenant[0] : rawTenant;
    return this.outbox.createBookingWithOutbox(tenantId, parsed.customerName);
  }

  @Post('outbox/relay')
  relay() {
    const relayed = this.outbox.relayPending((env) => {
      this.consumer.handleEvent(env);
    });
    return { relayed };
  }

  @Post('events/deliver')
  deliver(@Body() envelope: DomainEventEnvelope) {
    return this.consumer.handleEvent(envelope);
  }

  @Get('activity-logs')
  getLogs() {
    return this.consumer.listActivityLogs();
  }

  @Get('dlq')
  getDlq() {
    return this.consumer.listDlq();
  }
}
