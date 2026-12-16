import { Body, Controller, Param, Post } from '@nestjs/common';
import { BookingAggregate, SubscriptionAggregate } from './aggregates.js';
import { Money, TenantId, TimeRange } from './value-objects.js';

@Controller('v1/ddd')
export class DddController {
  private readonly bookings = new Map<string, BookingAggregate>();
  private readonly subs = new Map<string, SubscriptionAggregate>();

  constructor() {
    this.bookings.set(
      'bk-1',
      new BookingAggregate(
        'bk-1',
        TenantId.of('ten-a'),
        TimeRange.create(new Date('2026-12-20T09:00:00Z'), new Date('2026-12-20T10:00:00Z')),
        Money.idr(50000n),
      ),
    );
    this.subs.set('sub-1', new SubscriptionAggregate('sub-1'));
  }

  @Post('bookings/:id/reschedule')
  reschedule(@Param('id') id: string, @Body() body: { startsAt: string; endsAt: string; now: string }) {
    const agg = this.bookings.get(id)!;
    agg.reschedule(TimeRange.create(new Date(body.startsAt), new Date(body.endsAt)), new Date(body.now));
    return {
      id: agg.id,
      rescheduleCount: agg.currentRescheduleCount,
      events: agg.pullDomainEvents().map((e) => e.name),
    };
  }

  @Post('subscriptions/:id/past-due')
  markPastDue(@Param('id') id: string) {
    const sub = this.subs.get(id)!;
    sub.markPastDue();
    return { id: sub.id, status: sub.currentStatus };
  }
}
