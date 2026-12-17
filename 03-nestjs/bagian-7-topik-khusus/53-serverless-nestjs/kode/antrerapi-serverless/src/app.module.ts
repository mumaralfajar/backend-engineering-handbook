import { Module } from '@nestjs/common';
import { ServerlessBootstrapService } from './serverless-bootstrap.service.js';
import { WebhookFunctionController } from './webhook-function.controller.js';

@Module({
  controllers: [WebhookFunctionController],
  providers: [ServerlessBootstrapService],
  exports: [ServerlessBootstrapService],
})
export class AppModule {}
