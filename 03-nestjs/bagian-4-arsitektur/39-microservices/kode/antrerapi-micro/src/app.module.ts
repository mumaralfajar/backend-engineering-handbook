import { Module } from '@nestjs/common';
import { MicroController } from './micro.controller.js';
import { MicroService } from './micro.service.js';

@Module({
  controllers: [MicroController],
  providers: [MicroService],
})
export class AppModule {}
