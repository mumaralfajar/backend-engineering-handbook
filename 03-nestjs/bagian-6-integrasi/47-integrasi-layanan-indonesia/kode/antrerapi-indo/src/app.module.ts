import { Module } from '@nestjs/common';
import { INDO_SECRETS, IndoIntegrationController } from './indo-integration.controller.js';
import { PaymentGatewayIntegrationService } from './payment-gateway.service.js';

@Module({
  controllers: [IndoIntegrationController],
  providers: [
    PaymentGatewayIntegrationService,
    {
      provide: INDO_SECRETS,
      useValue: {
        midtransServerKey: process.env.MIDTRANS_SERVER_KEY ?? 'midtrans-sandbox-secret',
        xenditCallbackToken: process.env.XENDIT_CALLBACK_TOKEN ?? 'xendit-verify-secret',
        whatsappVerifyToken: process.env.WA_VERIFY_TOKEN ?? 'wa-verify-token',
        whatsappAppSecret: process.env.WA_APP_SECRET ?? 'wa-app-secret',
      },
    },
  ],
})
export class AppModule {}
