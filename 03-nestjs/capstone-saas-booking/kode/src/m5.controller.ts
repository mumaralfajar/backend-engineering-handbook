import { Body, Controller, Get, Headers, Post, Query } from '@nestjs/common';
import { M5IntegrasiAiService } from './m5-integrasi-ai.service.js';
import { M5PlatformHardeningService } from './m5-platform-hardening.service.js';

@Controller('v1/m5')
export class M5Controller {
  constructor(
    private readonly integrasiAi: M5IntegrasiAiService,
    private readonly hardening: M5PlatformHardeningService,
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

  @Post('chatbot/turn')
  chatbotTurn(
    @Body()
    body: {
      phoneNumberId: string;
      message: string;
      tools: Array<'checkAvailability' | 'createBooking' | 'getMyBookings' | 'cancelBooking'>;
      confirmation?: string;
      quotaRemaining: number;
    },
  ) {
    return this.integrasiAi.runChatbotTurn(body);
  }

  @Get('rls-check')
  rlsCheck(@Headers('x-tenant-id') tenantId = 'tenant-melati') {
    return this.hardening.executeWithClsAndRls(tenantId, (sql) => ({ tenantId, sql }));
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
