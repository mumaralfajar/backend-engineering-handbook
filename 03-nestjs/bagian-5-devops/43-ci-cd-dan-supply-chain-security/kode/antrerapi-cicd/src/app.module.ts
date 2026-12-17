import { Module } from '@nestjs/common';
import { CicdGateController } from './cicd-gate.controller.js';
import { CicdGateService } from './cicd-gate.service.js';

@Module({
  controllers: [CicdGateController],
  providers: [CicdGateService],
})
export class AppModule {}
