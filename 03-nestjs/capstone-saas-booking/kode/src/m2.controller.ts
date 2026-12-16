import { Body, Controller, Delete, Get, Headers, HttpCode, HttpStatus, Inject, Param, Patch, Post, Query, Res } from '@nestjs/common';
import { M2AsyncIntegrationService } from './m2-async-integration.service.js';
import { M2AuthAuthzService } from './m2-auth-authz.service.js';
import { M2SecurityCacheService } from './m2-security-cache.service.js';

interface ResLike {
  status(code: number): ResLike;
  setHeader(name: string, value: string): void;
  json(body: unknown): void;
}

@Controller('v1/m2')
export class M2Controller {
  constructor(
    @Inject(M2AuthAuthzService) private readonly authz: M2AuthAuthzService,
    @Inject(M2SecurityCacheService) private readonly secCache: M2SecurityCacheService,
    @Inject(M2AsyncIntegrationService) private readonly asyncSvc: M2AsyncIntegrationService,
  ) {}

  @Post('auth/login')
  login(@Body() body: { email: string; password: string; tenantId?: string }) {
    return this.authz.login(body.email, body.password, body.tenantId);
  }

  @Post('auth/refresh')
  refresh(@Body() body: { refreshToken: string }) {
    return this.authz.refresh(body.refreshToken);
  }

  @Patch('bookings/:id')
  updateBooking(
    @Headers('authorization') authHeader: string | undefined,
    @Param('id') id: string,
    @Body() body: { status: string },
  ) {
    const claims = this.authz.verifyBearer(authHeader);
    return this.authz.updateBookingWithPolicy(claims, id, body.status);
  }

  @Get('widget/availability')
  widgetAvailability(
    @Headers('x-api-key') apiKey: string,
    @Headers('origin') origin: string | undefined,
    @Headers('x-tenant-slug') tenantId: string,
    @Query('date') date: string,
    @Res() res: ResLike,
  ) {
    try {
      this.secCache.checkWidgetAccess(apiKey, origin, tenantId);
    } catch (err: unknown) {
      const e = err as { getResponse?: () => { retryAfterSeconds?: number }; getStatus?: () => number };
      const resp = e.getResponse?.();
      if (resp?.retryAfterSeconds) {
        res.setHeader('Retry-After', String(resp.retryAfterSeconds));
      }
      throw err;
    }
    const cached = this.secCache.getCachedAvailability(tenantId, date ?? '2026-12-10');
    res.setHeader('X-Cache', cached.cache);
    res.status(HttpStatus.OK).json({ ...cached, computeCount: this.secCache.getComputeCount() });
  }

  @Post('cache/invalidate')
  invalidateCache(@Headers('x-tenant-slug') tenantId: string, @Body() body: { date: string }) {
    return { invalidated: this.secCache.invalidateAvailability(tenantId, body.date) };
  }

  @Post('audit')
  audit(@Headers('x-tenant-slug') tenantId: string, @Body() body: { priceIdr: number }) {
    return this.secCache.recordAudit(tenantId, 'usr-rina', 'PRICE_CHANGE', { priceIdr: 50000 }, { priceIdr: body.priceIdr });
  }

  @Get('audit')
  listAudit(@Headers('x-tenant-slug') tenantId: string) {
    return this.secCache.listAudits(tenantId);
  }

  @Post('exports/:customerId')
  exportData(@Headers('x-tenant-slug') tenantId: string, @Param('customerId') customerId: string) {
    return this.secCache.createSignedExport(tenantId, customerId);
  }

  @Get('exports/verify')
  verifyExport(@Query('key') key: string, @Query('exp') exp: string, @Query('sig') sig: string) {
    return { valid: this.secCache.verifySignedExport(key, Number(exp), sig) };
  }

  @Post('jobs')
  scheduleJob(@Body() body: { id: string; delayMs: number }) {
    return this.asyncSvc.scheduleJob(body.id, body.delayMs);
  }

  @Delete('jobs/:id')
  cancelJob(@Param('id') id: string) {
    return { cancelled: this.asyncSvc.cancelJob(id) };
  }

  @Post('jobs/tick')
  tickJobs() {
    return { ran: this.asyncSvc.tickJobs() };
  }

  @Post('outbox/emit')
  emitOutbox(@Headers('x-tenant-slug') tenantId: string, @Body() body: { type: 'booking.confirmed' }) {
    const eventId = this.asyncSvc.emitOutbox(tenantId, body.type);
    const relayed = this.asyncSvc.relayAndConsume();
    return { eventId, relayed, ...this.asyncSvc.getSnapshot() };
  }

  @Post('webhooks/gateway')
  @HttpCode(HttpStatus.OK)
  gatewayWebhook(
    @Body()
    body: {
      order_id: string;
      status_code: string;
      gross_amount: string;
      transaction_status: string;
      signature_key: string;
    },
  ) {
    return this.asyncSvc.handleGatewayWebhook(body);
  }

  @Post('notifications')
  notify(@Body() body: { channel: 'EMAIL' | 'WHATSAPP'; template: string; to: string }) {
    return this.asyncSvc.sendNotification(body.channel, body.template, body.to);
  }
}
