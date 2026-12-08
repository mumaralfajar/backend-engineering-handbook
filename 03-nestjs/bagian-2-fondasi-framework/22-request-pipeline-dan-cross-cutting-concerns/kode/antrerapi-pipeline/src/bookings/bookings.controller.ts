// File: antrerapi-pipeline/src/bookings/bookings.controller.ts
import { Body, Controller, Get, Inject, Param, Post, UseInterceptors } from '@nestjs/common';
import { HandlerLogInterceptor } from '../http/handler-log.interceptor.js';
import { CurrentTenant } from '../tenancy/current-tenant.decorator.js';
import { RequiresFeature } from '../tenancy/feature.guard.js';
import type { Tenant } from '../tenancy/tenant-directory.js';
import { type CreateBookingInput, createBookingSchema } from './booking.schemas.js';
import { type Booking, BookingService } from './booking.service.js';

@Controller('bookings')
@UseInterceptors(HandlerLogInterceptor)
export class BookingsController {
  private readonly service: BookingService;

  constructor(@Inject(BookingService) service: BookingService) {
    this.service = service;
  }

  @Get()
  list(@CurrentTenant() tenant: Tenant): Booking[] {
    return this.service.list(tenant);
  }

  @Post()
  create(
    @CurrentTenant() tenant: Tenant,
    @Body({ schema: createBookingSchema }) body: CreateBookingInput,
  ): Promise<Booking> {
    return this.service.create(tenant, body);
  }

  @Post(':id/deposit-quote')
  @RequiresFeature('deposit')
  quoteDeposit(@CurrentTenant() tenant: Tenant, @Param('id') id: string) {
    return this.service.quoteDeposit(tenant, id);
  }
}
