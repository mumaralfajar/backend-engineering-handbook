import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  Sse,
} from '@nestjs/common';
import { Observable, of } from 'rxjs';
import { z } from 'zod';
import { SaasBookingService } from './saas-booking.service.js';

const TenantSchema = z.object({
  slug: z.string(),
  name: z.string().min(1),
  timezone: z.string().default('Asia/Makassar'),
  openOnHoliday: z.boolean().optional(),
});

const BookingSchema = z.object({
  staffId: z.string().min(1),
  serviceId: z.string().min(1),
  startIso: z.string().min(1),
  customerName: z.string().min(1),
});

@Controller('v1')
export class SaasBookingController {
  constructor(private readonly service: SaasBookingService) {}

  private resolveTenant(slug?: string, legacy?: string): string {
    const resolved = slug?.trim() || legacy?.trim();
    if (!resolved) {
      throw new BadRequestException('Header X-Tenant-Slug wajib diisi.');
    }
    return resolved;
  }

  @Post('tenants')
  @HttpCode(HttpStatus.CREATED)
  createTenant(@Body() body: unknown) {
    const parsed = TenantSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException(parsed.error.flatten());
    }
    return this.service.createTenant(parsed.data);
  }

  @Get('availability')
  getAvailability(
    @Headers('x-tenant-slug') slug: string | undefined,
    @Headers('x-tenant') legacy: string | undefined,
    @Query('date') date: string
  ) {
    return { slots: this.service.getAvailability(this.resolveTenant(slug, legacy), date) };
  }

  @Post('bookings')
  @HttpCode(HttpStatus.CREATED)
  createBooking(
    @Headers('x-tenant-slug') slug: string | undefined,
    @Headers('x-tenant') legacy: string | undefined,
    @Headers('idempotency-key') idempotencyKey: string | undefined,
    @Body() body: unknown
  ) {
    if (!idempotencyKey?.trim()) {
      throw new BadRequestException('Header Idempotency-Key wajib diisi.');
    }
    const parsed = BookingSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException(parsed.error.flatten());
    }
    return this.service.createBooking(
      this.resolveTenant(slug, legacy),
      idempotencyKey.trim(),
      parsed.data
    );
  }

  @Get('bookings')
  listBookings(
    @Headers('x-tenant-slug') slug: string | undefined,
    @Headers('x-tenant') legacy: string | undefined,
    @Query('cursor') cursor?: string
  ) {
    return this.service.listBookings(this.resolveTenant(slug, legacy), cursor);
  }

  @Patch('bookings/:id/reschedule')
  reschedule(
    @Headers('x-tenant-slug') slug: string | undefined,
    @Headers('x-tenant') legacy: string | undefined,
    @Param('id') id: string,
    @Body() body: { newStartIso: string; nowIso?: string }
  ) {
    return this.service.rescheduleBooking(
      this.resolveTenant(slug, legacy),
      id,
      body.newStartIso,
      body.nowIso ?? new Date().toISOString()
    );
  }

  @Sse('bookings/stream')
  streamBookings(): Observable<{ data: { event: string } }> {
    return of({ data: { event: 'booking-stream-ready' } });
  }
}
