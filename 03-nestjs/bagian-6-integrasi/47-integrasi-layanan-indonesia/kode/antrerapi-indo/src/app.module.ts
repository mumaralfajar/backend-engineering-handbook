import { Module } from '@nestjs/common';
import { IndoIntegrationController } from './indo-integration.controller.js';
import { PaymentGatewayIntegrationService } from './payment-gateway.service.js';

@Module({
  controllers: [IndoIntegrationController],
  providers: [PaymentGatewayIntegrationService],
  exports: [PaymentGatewayIntegrationService],
})
export class AppModule {}
