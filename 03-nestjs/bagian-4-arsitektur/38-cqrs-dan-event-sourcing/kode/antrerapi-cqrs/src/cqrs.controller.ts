import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { CqrsService } from './cqrs.service.js';

@Controller('v1')
export class CqrsController {
  private readonly cqrs: CqrsService;

  constructor(cqrs: CqrsService) {
    this.cqrs = cqrs;
  }

  @Post('commands/bookings')
  create(@Body() body: { eventId: string; bookingId: string; tenantId: string; amountIdr: number }) {
    return this.cqrs.createBooking(body.eventId, body.bookingId, body.tenantId, body.amountIdr);
  }

  @Post('commands/bookings/:id/complete')
  complete(@Param('id') id: string, @Body() body: { eventId: string }) {
    return this.cqrs.completeBooking(body.eventId, id);
  }

  @Get('queries/dashboard/:tenantId')
  dashboard(@Param('tenantId') tenantId: string) {
    return this.cqrs.getDashboard(tenantId);
  }
}
