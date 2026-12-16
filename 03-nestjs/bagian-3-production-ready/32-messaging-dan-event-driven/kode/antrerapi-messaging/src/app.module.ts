import { Module } from '@nestjs/common';
import { ConsumerService } from './consumer.service.js';
import { MessagingController } from './messaging.controller.js';
import { OutboxService } from './outbox.service.js';

@Module({
  controllers: [MessagingController],
  providers: [OutboxService, ConsumerService],
})
export class AppModule {}
