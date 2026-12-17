import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  HttpStatus,
  Inject,
  NotFoundException,
  Param,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { z } from 'zod';
import { AbilityFactory } from './ability.factory.js';
import type { BookingRecord } from './authz.types.js';
import { Roles } from './roles.decorator.js';
import { type AuthzRequest, JwtAuthGuard, RolesGuard } from './roles.guard.js';

const UpdateBookingSchema = z.object({
  status: z.enum(['CONFIRMED', 'CHECKED_IN']),
});

@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('v1')
export class BookingController {
  private readonly bookings: BookingRecord[] = [
    { id: 'bkg-1', tenantId: 'salon-melati', staffId: 'stf-sari', customerName: 'Budi', status: 'CONFIRMED' },
    { id: 'bkg-2', tenantId: 'salon-melati', staffId: 'stf-dani', customerName: 'Dewi', status: 'CONFIRMED' },
    { id: 'bkg-3', tenantId: 'barber-jaya', staffId: 'stf-andi', customerName: 'Eko', status: 'CONFIRMED' },
  ];

  constructor(@Inject(AbilityFactory) private readonly abilityFactory: AbilityFactory) {}

  @Roles('OWNER')
  @Get('billing/subscription')
  getSubscription(@Req() req: AuthzRequest) {
    return { tenantId: req.user!.tenantId, plan: 'PRO', monthlyPriceIdr: 149000 };
  }

  @Roles('OWNER', 'ADMIN')
  @Post('services')
  createService(@Req() req: AuthzRequest, @Body() body: { name?: string }) {
    return { tenantId: req.user!.tenantId, name: body?.name ?? 'Potong Rambut', created: true };
  }

  @Roles('OWNER', 'ADMIN', 'STAFF')
  @Patch('bookings/:id')
  updateBooking(@Param('id') id: string, @Body() body: unknown, @Req() req: AuthzRequest) {
    const parsed = UpdateBookingSchema.parse(body);
    const user = req.user!;
    const booking = this.bookings.find((b) => b.id === id && b.tenantId === user.tenantId);

    if (!booking) {
      throw new NotFoundException({
        type: 'https://antrerapi.test/errors/booking-not-found',
        title: 'Not Found',
        status: HttpStatus.NOT_FOUND,
        detail: `Booking ${id} tidak ditemukan pada tenant ${user.tenantId}.`,
      });
    }

    const ability = this.abilityFactory.defineAbilityFor(user);
    if (!ability.canBooking('update', booking)) {
      throw new ForbiddenException({
        type: 'https://antrerapi.test/errors/forbidden-booking-ownership',
        title: 'Forbidden',
        status: HttpStatus.FORBIDDEN,
        detail: 'Anda hanya boleh mengubah booking yang ditugaskan kepada Anda sendiri.',
      });
    }

    booking.status = parsed.status;
    return booking;
  }
}
