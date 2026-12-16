import {
  BadRequestException,
  Body,
  Controller,
  Headers,
  HttpCode,
  HttpStatus,
  Post,
} from '@nestjs/common';
import { z } from 'zod';
import { BookingTransactionService } from './booking-transaction.service.js';

const CreateBookingSchema = z.object({
  staffId: z.string().min(1),
  slotIso: z.string().min(1),
  customerName: z.string().min(1),
  expectedSlotVersion: z.number().int().positive().optional(),
});

@Controller('v1/bookings')
export class BookingController {
  constructor(private readonly service: BookingTransactionService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  async create(
    @Headers('x-tenant-slug') tenantSlugHeader: string | undefined,
    @Headers('x-tenant') tenantAliasHeader: string | undefined,
    @Headers('idempotency-key') idempotencyKey: string | undefined,
    @Body() body: unknown
  ) {
    const tenantSlug = tenantSlugHeader?.trim() || tenantAliasHeader?.trim();
    if (!tenantSlug) {
      throw new BadRequestException('Header X-Tenant-Slug wajib diisi.');
    }
    if (!idempotencyKey?.trim()) {
      throw new BadRequestException('Header Idempotency-Key wajib diisi.');
    }
    const parsed = CreateBookingSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException(parsed.error.flatten());
    }
    return this.service.createBooking(idempotencyKey.trim(), {
      tenantSlug,
      ...parsed.data,
    });
  }
}
