import { Module } from '@nestjs/common';
import { ContainerPolicyController } from './container-policy.controller.js';
import { ContainerPolicyService } from './container-policy.service.js';

@Module({
  controllers: [ContainerPolicyController],
  providers: [ContainerPolicyService],
})
export class AppModule {}
