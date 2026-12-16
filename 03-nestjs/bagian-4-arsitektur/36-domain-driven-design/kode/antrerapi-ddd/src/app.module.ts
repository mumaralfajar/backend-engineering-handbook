import { Module } from '@nestjs/common';
import { DddController } from './ddd.controller.js';

@Module({
  controllers: [DddController],
})
export class AppModule {}
