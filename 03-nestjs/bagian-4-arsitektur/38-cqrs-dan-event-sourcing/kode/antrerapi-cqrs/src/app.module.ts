import { Module } from '@nestjs/common';
import { CqrsController } from './cqrs.controller.js';
import { CqrsService } from './cqrs.service.js';

@Module({
  controllers: [CqrsController],
  providers: [CqrsService],
})
export class AppModule {}
