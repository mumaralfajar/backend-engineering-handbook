import { Module } from '@nestjs/common';
import { TenantContextService } from './tenant-context.service.js';
import { TenantOpsController } from './tenant-ops.controller.js';

@Module({
  controllers: [TenantOpsController],
  providers: [TenantContextService],
  exports: [TenantContextService],
})
export class AppModule {}
