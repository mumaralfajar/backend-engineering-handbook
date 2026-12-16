import { Body, Controller, Get, HttpCode, HttpStatus, Inject, Param, Post } from '@nestjs/common';
import { ResilientClientService } from './resilient-client.service.js';
import { type PaymentWebhookPayload, WebhookService } from './webhook.service.js';

@Controller('v1/payments')
export class ResilienceController {
  constructor(
    @Inject(ResilientClientService) private readonly client: ResilientClientService,
    @Inject(WebhookService) private readonly webhook: WebhookService,
  ) {}

  @Post('charge')
  charge(@Body() body: Record<string, unknown>) {
    return this.client.postWithResilience('https://payment-sim.local/snap/v1/transactions', body);
  }

  @Get('circuit-state')
  circuitState() {
    return { state: this.client.getCircuitState() };
  }

  @Post('webhooks/payment')
  @HttpCode(HttpStatus.OK)
  receiveWebhook(@Body() body: PaymentWebhookPayload) {
    return this.webhook.handleWebhook(body);
  }

  @Get('orders/:orderId')
  getOrder(@Param('orderId') orderId: string) {
    return this.webhook.getOrderSummary(orderId);
  }
}
