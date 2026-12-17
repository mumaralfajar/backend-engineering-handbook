import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  Inject,
  Post,
  Query,
  Req,
  UnauthorizedException,
} from '@nestjs/common';
import type { RawBodyRequest } from '@nestjs/common';
import { z } from 'zod';
import {
  PaymentGatewayIntegrationService,
  type MidtransWebhookPayload,
  type XenditWebhookPayload,
} from './payment-gateway.service.js';

export const INDO_SECRETS = Symbol('INDO_SECRETS');

export interface IndoIntegrationSecrets {
  midtransServerKey: string;
  xenditCallbackToken: string;
  whatsappVerifyToken: string;
  whatsappAppSecret: string;
}

const WhatsAppTemplateSchema = z.object({
  phoneNumberId: z.string().min(1),
  to: z.string().min(8),
  templateName: z.enum(['booking_reminder_h1', 'booking_reminder_2h', 'booking_confirmed']),
});

@Controller()
export class IndoIntegrationController {
  constructor(
    @Inject(PaymentGatewayIntegrationService) private readonly service: PaymentGatewayIntegrationService,
    @Inject(INDO_SECRETS) private readonly secrets: IndoIntegrationSecrets,
  ) {}

  // Secret Midtrans selalu diambil dari konfigurasi server (INDO_SECRETS), TIDAK pernah dari header client!
  @Post('webhooks/midtrans')
  @HttpCode(200)
  onMidtransWebhook(@Body() body: MidtransWebhookPayload) {
    return this.service.handleMidtransWebhook(body, this.secrets.midtransServerKey);
  }

  @Post('webhooks/xendit')
  @HttpCode(200)
  onXenditWebhook(
    @Body() body: XenditWebhookPayload,
    @Headers('x-callback-token') callbackToken = '',
  ) {
    return this.service.handleXenditWebhook(body, callbackToken, this.secrets.xenditCallbackToken);
  }

  @Get('webhooks/whatsapp')
  verifyWhatsApp(
    @Query('hub.mode') mode = '',
    @Query('hub.verify_token') verifyToken = '',
    @Query('hub.challenge') challenge = '',
  ) {
    return this.service.verifyWhatsAppChallenge(
      mode,
      verifyToken,
      challenge,
      this.secrets.whatsappVerifyToken,
    );
  }

  // Verifikasi HMAC-SHA256 WhatsApp wajib memakai req.rawBody persis (bukan JSON.stringify(body)).
  @Post('webhooks/whatsapp')
  @HttpCode(200)
  onWhatsAppEvent(
    @Req() req: RawBodyRequest<{ rawBody?: Buffer }>,
    @Headers('x-hub-signature-256') signature = '',
  ) {
    if (!req.rawBody) {
      throw new BadRequestException('rawBody tidak tersedia; aktifkan { rawBody: true } di NestFactory.');
    }
    if (!this.service.verifyWhatsAppSignature(req.rawBody, signature, this.secrets.whatsappAppSecret)) {
      throw new UnauthorizedException('Signature WhatsApp tidak valid');
    }
    return { accepted: true };
  }

  @Post('notifications/whatsapp/template')
  sendTemplate(@Body() body: unknown) {
    const parsed = WhatsAppTemplateSchema.parse(body);
    return this.service.sendWhatsAppUtilityTemplate(parsed);
  }
}
