import { BadRequestException, Body, Controller, Get, HttpStatus, Inject, Post, Query, Req, Res } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { z } from 'zod';
import { AvailabilityService } from './availability.service.js';
import { InMemoryTtlCacheStore } from './cache.store.js';

const CreateBookingSchema = z.object({
  date: z.string().min(10),
  slot: z.string().min(5),
});

interface ReqLike {
  headers: Record<string, string | string[] | undefined>;
}

interface ResLike {
  status(code: number): ResLike;
  setHeader(name: string, value: string): void;
  json(body: unknown): void;
  send(): void;
}

@Controller('v1')
export class AvailabilityController {
  constructor(
    @Inject(AvailabilityService) private readonly availability: AvailabilityService,
    @Inject(InMemoryTtlCacheStore) private readonly cache: InMemoryTtlCacheStore,
  ) {}

  @Get('availability')
  async getAvailability(
    @Query('date') date: string,
    @Query('serviceId') serviceId: string,
    @Req() req: ReqLike,
    @Res() res: ResLike,
  ): Promise<void> {
    const tenantId = this.resolveTenant(req);
    const { value: slots, cacheStatus } = await this.availability.getAvailability(
      tenantId,
      date ?? '2026-12-10',
      serviceId ?? 'svc-potong',
    );

    const payload = { tenantId, date: date ?? '2026-12-10', serviceId: serviceId ?? 'svc-potong', slots };
    const etag = `"${createHash('sha256').update(JSON.stringify(payload)).digest('hex').slice(0, 16)}"`;

    res.setHeader('X-Cache', cacheStatus);
    res.setHeader('ETag', etag);

    const rawIfNoneMatch = req.headers['if-none-match'];
    const ifNoneMatch = Array.isArray(rawIfNoneMatch) ? rawIfNoneMatch[0] : rawIfNoneMatch;
    if (ifNoneMatch === etag) {
      res.status(HttpStatus.NOT_MODIFIED).send();
      return;
    }

    res.status(HttpStatus.OK).json(payload);
  }

  @Post('bookings')
  createBooking(@Body() body: unknown, @Req() req: ReqLike) {
    const tenantId = this.resolveTenant(req);
    const parsed = CreateBookingSchema.parse(body);
    return this.availability.createBooking(tenantId, parsed.date, parsed.slot);
  }

  @Get('cache/stats')
  getStats() {
    return this.cache.getStats();
  }

  private resolveTenant(req: ReqLike): string {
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
