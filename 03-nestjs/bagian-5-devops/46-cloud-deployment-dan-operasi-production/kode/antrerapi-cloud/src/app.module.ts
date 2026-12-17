import { Module } from '@nestjs/common';
import { CloudOpsController } from './cloud-ops.controller.js';
import { CloudOpsService } from './cloud-ops.service.js';

@Module({
  controllers: [CloudOpsController],
  providers: [CloudOpsService],
})
export class AppModule {}
