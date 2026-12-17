import { Module } from '@nestjs/common';
import { InternalsController } from './internals.controller.js';
import { NodeInternalsService } from './node-internals.service.js';

@Module({
  controllers: [InternalsController],
  providers: [NodeInternalsService],
  exports: [NodeInternalsService],
})
export class AppModule {}
