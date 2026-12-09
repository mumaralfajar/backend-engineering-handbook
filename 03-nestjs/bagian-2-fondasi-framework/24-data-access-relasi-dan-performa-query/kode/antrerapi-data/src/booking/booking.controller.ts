// File: antrerapi-data/src/booking/booking.controller.ts
import { Controller, Get, Inject, Param, Query } from '@nestjs/common';
import { parseOrThrow } from '../common/validation.js';
import { type BookingPageDto, bookingListQuerySchema } from './booking.dto.js';
import { BookingService } from './booking.service.js';

@Controller('api/v1/tenants/:tenantSlug/bookings')
export class BookingController {
  private readonly bookings: BookingService;

  public constructor(@Inject(BookingService) bookings: BookingService) {
    this.bookings = bookings;
  }

  @Get()
  public async list(
    @Param('tenantSlug') tenantSlug: string,
    @Query() rawQuery: unknown,
  ): Promise<BookingPageDto> {
    return this.bookings.list(tenantSlug, parseOrThrow(bookingListQuerySchema, rawQuery));
  }
}
