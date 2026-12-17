import { Body, Controller, Get, Inject, Post, Query, Req, UseGuards } from '@nestjs/common';
import { type CapstoneJwtRequest, JwtAuthGuard } from './jwt-auth.guard.js';
import { M5IntegrasiAiService } from './m5-integrasi-ai.service.js';
import { M5PlatformHardeningService } from './m5-platform-hardening.service.js';

@Controller('v1/m5')
export class M5Controller {
  constructor(
    @Inject(M5IntegrasiAiService) private readonly integrasiAi: M5IntegrasiAiService,
    @Inject(M5PlatformHardeningService) private readonly hardening: M5PlatformHardeningService,
  ) {}

  @Post('payments/charge')
  createCharge(@Body() body: { tenantSlug: string; orderId: string; amountIdr: number }) {
    return this.integrasiAi.createChargeContract(body.tenantSlug, body.orderId, body.amountIdr);
  }

  @Post('legacy/translate')
  translateLegacy(
    @Body()
    body: {
      kode_booking: string;
      slug_usaha: string;
      nominal_rp: string;
      tgl_jam: string;
      kode_status: 0 | 1 | 9;
    },
  ) {
    return this.integrasiAi.translateLegacyBooking(body);
  }

  // Tenant & kuota diambil/dikelola di sisi server berdasarkan JWT terverifikasi.
  @UseGuards(JwtAuthGuard)
  @Post('chatbot/turn')
  chatbotTurn(
    @Req() req: CapstoneJwtRequest,
    @Body()
    body: {
      phoneNumberId: string;
      message: string;
      tools: Array<'checkAvailability' | 'createBooking' | 'getMyBookings' | 'cancelBooking'>;
      confirmation?: string;
    },
  ) {
    return this.integrasiAi.runChatbotTurn({
      serverTenantSlug: req.user!.tenantId,
      ...body,
    });
  }

  // Simulasi CLS + RLS: tenantId berasal dari JWT terautentikasi, bukan header x-tenant-id.
  @UseGuards(JwtAuthGuard)
  @Get('rls-check')
  rlsCheck(@Req() req: CapstoneJwtRequest) {
    const tenantId = req.user!.tenantId;
    return this.hardening.executeWithClsAndRls(tenantId, (sql) => ({ simulationMode: true, tenantId, sql }));
  }

  @Get('export-csv')
  exportCsv(@Query('rows') rows = '100') {
    return this.hardening.streamCsvExport(Number.parseInt(rows, 10) || 100);
  }

  @Get('hardening/owasp')
  owaspSummary() {
    return this.hardening.verifyOwaspTop10Checklist();
  }
}
