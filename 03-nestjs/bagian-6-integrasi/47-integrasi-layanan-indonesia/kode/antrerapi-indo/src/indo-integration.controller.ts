import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  Post,
  Query,
  UnauthorizedException,
} from '@nestjs/common';
import { z } from 'zod';
import {
  PaymentGatewayIntegrationService,
  type MidtransWebhookPayload,
  type XenditWebhookPayload,
} from './payment-gateway.service.js';

const WhatsAppTemplateSchema = z.object({
  phoneNumberId: z.string().min(1),
  to: z.string().min(8),
  templateName: z.enum(['booking_reminder_h1', 'booking_reminder_2h', 'booking_confirmed']),
});

@Controller()
export class IndoIntegrationController {
  constructor(private readonly service: PaymentGatewayIntegrationService) {}

  @Post('webhooks/midtrans')
  @HttpCode(200)
  onMidtransWebhook(
    @Body() body: MidtransWebhookPayload,
    @Headers('x-server-key') serverKey = 'midtrans-sandbox-secret',
  ) {
    return this.service.handleMidtransWebhook(body, serverKey);
  }

  @Post('webhooks/xendit')
  @HttpCode(200)
  onXenditWebhook(
    @Body() body: XenditWebhookPayload,
    @Headers('x-callback-token') callbackToken = '',
  ) {
    return this.service.handleXenditWebhook(body, callbackToken, 'xendit-verify-secret');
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
      'wa-verify-token',
    );
  }

  @Post('webhooks/whatsapp')
  @HttpCode(200)
  onWhatsAppEvent(
    @Body() body: Record<string, unknown>,
    @Headers('x-hub-signature-256') signature = '',
  ) {
    const rawBuffer = Buffer.from(JSON.stringify(body), 'utf8');
    if (!this.service.verifyWhatsAppSignature(rawBuffer, signature, 'wa-app-secret')) {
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
