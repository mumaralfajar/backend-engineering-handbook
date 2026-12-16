import { Module } from '@nestjs/common';
import { PerfController } from './perf.controller.js';
import { PerfService } from './perf.service.js';

@Module({
  controllers: [PerfController],
  providers: [PerfService],
})
export class AppModule {}
