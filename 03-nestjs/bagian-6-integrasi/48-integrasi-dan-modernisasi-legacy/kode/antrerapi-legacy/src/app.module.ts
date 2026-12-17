import { Module } from '@nestjs/common';
import { LegacyAclService } from './legacy-acl.service.js';
import { LegacyBridgeController } from './legacy-bridge.controller.js';

@Module({
  controllers: [LegacyBridgeController],
  providers: [LegacyAclService],
  exports: [LegacyAclService],
})
export class AppModule {}
