// File: antrerapi-data/src/availability/availability.controller.ts
import { Controller, Get, Inject, Param, Query } from '@nestjs/common';
import { z } from 'zod';
import { dateParam, parseOrThrow } from '../common/validation.js';
import { type AvailabilityDto, AvailabilityService } from './availability.service.js';

const availabilityQuerySchema = z.strictObject({
  serviceCode: z
    .string()
    .regex(/^[A-Za-z0-9-]{2,32}$/, 'Kode layanan tidak valid.')
    .transform((value) => value.toUpperCase()),
  date: dateParam,
});

@Controller('api/v1/tenants/:tenantSlug/availability')
export class AvailabilityController {
  private readonly availability: AvailabilityService;

  public constructor(@Inject(AvailabilityService) availability: AvailabilityService) {
    this.availability = availability;
  }

  @Get()
  public async find(
    @Param('tenantSlug') tenantSlug: string,
    @Query() rawQuery: unknown,
  ): Promise<AvailabilityDto> {
    const { serviceCode, date } = parseOrThrow(availabilityQuerySchema, rawQuery);
    return this.availability.find(tenantSlug, serviceCode, date);
  }
}
