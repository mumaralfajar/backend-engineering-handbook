import { Controller, Get, Post, Query } from '@nestjs/common';
import { ServerlessBootstrapService, type WorkloadKind } from './serverless-bootstrap.service.js';

@Controller('serverless')
export class WebhookFunctionController {
  constructor(private readonly service: ServerlessBootstrapService) {}

  @Post('webhook')
  async handleWebhook() {
    const boot = await this.service.getOrInitHandler();
    return { accepted: true, ...boot };
  }

  @Get('placement')
  placement(@Query('kind') kind: WorkloadKind = 'webhook-receiver') {
    return { kind, target: this.service.recommendRuntime(kind) };
  }
}
