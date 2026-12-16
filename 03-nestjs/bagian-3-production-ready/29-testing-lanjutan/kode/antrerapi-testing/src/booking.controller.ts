import { BadRequestException, Controller, Get, HttpStatus, Inject, Param, Post, Req } from '@nestjs/common';
import { BookingService } from './booking.service.js';

interface ReqHeaders {
  headers: Record<string, string | string[] | undefined>;
}

@Controller('v1/bookings')
export class BookingController {
  constructor(@Inject(BookingService) private readonly service: BookingService) {}

  @Get(':id')
  getOne(@Param('id') id: string, @Req() req: ReqHeaders) {
    const tenantSlug = this.resolveTenant(req);
    return this.service.getOrThrow(tenantSlug, id);
  }

  @Post(':id/cancel')
  cancel(@Param('id') id: string, @Req() req: ReqHeaders) {
    const tenantSlug = this.resolveTenant(req);
    return this.service.cancel(tenantSlug, id);
  }

  private resolveTenant(req: ReqHeaders): string {
    const primary = req.headers['x-tenant-slug'];
    const fallback = req.headers['x-tenant'];
    const val = (Array.isArray(primary) ? primary[0] : primary) ?? (Array.isArray(fallback) ? fallback[0] : fallback);
    if (!val || !val.trim()) {
      throw new BadRequestException({
        type: 'https://antrerapi.test/errors/missing-tenant',
        title: 'Bad Request',
        status: HttpStatus.BAD_REQUEST,
        detail: 'Header X-Tenant-Slug wajib disertakan.',
      });
    }
    return val.trim().toLowerCase();
  }
}
