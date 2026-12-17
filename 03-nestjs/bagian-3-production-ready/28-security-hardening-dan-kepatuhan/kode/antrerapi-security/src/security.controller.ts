import { BadRequestException, Body, Controller, Get, HttpStatus, Inject, Param, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { z } from 'zod';
import { AuditTrailService } from './audit-trail.service.js';
import { JwtAuthGuard, type TenantAuthenticatedRequest } from './jwt-auth.guard.js';
import { PrivacyService } from './privacy.service.js';
import { RateLimitGuard } from './rate-limit.guard.js';

const UpdateServicePriceSchema = z.strictObject({
  priceIdr: z.number().int().positive(),
});

@Controller('v1')
export class SecurityController {
  private currentPriceIdr = 75000;

  constructor(
    @Inject(AuditTrailService) private readonly audit: AuditTrailService,
    @Inject(PrivacyService) private readonly privacy: PrivacyService,
  ) {}

  // Endpoint widget publik: dilindungi rate limiter per tenant, bukan autentikasi pengguna.
  @UseGuards(RateLimitGuard)
  @Get('widget/availability')
  widgetAvailability() {
    return { ok: true, slots: ['10:00', '11:00'] };
  }

  // Endpoint internal tenant: wajib JWT terverifikasi (tenantId & actorId berasal dari claims, bukan header client).
  @UseGuards(JwtAuthGuard)
  @Patch('services/potong-cuci')
  updateServicePrice(@Body() body: unknown, @Req() req: TenantAuthenticatedRequest) {
    const parsed = UpdateServicePriceSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        type: 'https://antrerapi.test/errors/validation-failed',
        title: 'Bad Request',
        status: HttpStatus.BAD_REQUEST,
        detail: 'Payload ditolak karena mengandung field terlarang atau tidak valid.',
      });
    }

    const user = req.user!;
    const beforePrice = this.currentPriceIdr;
    this.currentPriceIdr = parsed.data.priceIdr;

    const entry = this.audit.append({
      tenantId: user.tenantId,
      actorId: user.sub,
      action: 'SERVICE_PRICE_UPDATED',
      before: { priceIdr: beforePrice },
      after: { priceIdr: this.currentPriceIdr },
    });

    return { priceIdr: this.currentPriceIdr, auditId: entry.id };
  }

  @UseGuards(JwtAuthGuard)
  @Get('audit-entries')
  getAudit(@Req() req: TenantAuthenticatedRequest) {
    return this.audit.listByTenant(req.user!.tenantId);
  }

  @UseGuards(JwtAuthGuard)
  @Get('privacy/customers/:id/export')
  exportCustomer(@Param('id') id: string) {
    const data = this.privacy.exportCustomer(id);
    if (!data) return { found: false };
    return {
      ...data,
      maskedEmail: this.privacy.maskEmail(data.email),
      maskedPhone: this.privacy.maskPhone(data.phone),
    };
  }

  @UseGuards(JwtAuthGuard)
  @Post('privacy/customers/:id/anonymize')
  anonymizeCustomer(@Param('id') id: string) {
    return this.privacy.anonymizeCustomer(id);
  }
}
