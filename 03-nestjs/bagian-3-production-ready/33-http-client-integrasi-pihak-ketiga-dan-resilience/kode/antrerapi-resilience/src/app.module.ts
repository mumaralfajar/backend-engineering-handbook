import { Module } from '@nestjs/common';
import { ResilienceController } from './resilience.controller.js';
import { HTTP_TRANSPORT, RESILIENCE_CLOCK, ResilientClientService } from './resilient-client.service.js';
import { GATEWAY_SERVER_KEY, WebhookService } from './webhook.service.js';

@Module({
  controllers: [ResilienceController],
  providers: [
    ResilientClientService,
    WebhookService,
    {
      provide: HTTP_TRANSPORT,
      useValue: async () => ({ status: 200, body: { redirectUrl: 'https://pay.test/ok' } }),
    },
    {
      provide: RESILIENCE_CLOCK,
      useValue: () => new Date(),
    },
    {
      provide: GATEWAY_SERVER_KEY,
      useValue: 'SB-Mid-server-local-test',
    },
  ],
})
export class AppModule {}
