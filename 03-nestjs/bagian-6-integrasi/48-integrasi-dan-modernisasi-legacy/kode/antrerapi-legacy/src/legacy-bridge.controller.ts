import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { LegacyAclService, type LegacyBookingPayload } from './legacy-acl.service.js';

@Controller('api/legacy')
export class LegacyBridgeController {
  constructor(private readonly acl: LegacyAclService) {}

  @Get('route/:tenantSlug')
  resolveRoute(@Param('tenantSlug') tenantSlug: string) {
    return { tenantSlug, target: this.acl.routeTarget(tenantSlug) };
  }

  @Post('bookings/translate')
  translateBooking(@Body() payload: LegacyBookingPayload) {
    const domain = this.acl.toDomain(payload);
    const roundTrip = this.acl.toLegacyResponse(domain);
    return { domain, legacyContract: roundTrip };
  }
}
