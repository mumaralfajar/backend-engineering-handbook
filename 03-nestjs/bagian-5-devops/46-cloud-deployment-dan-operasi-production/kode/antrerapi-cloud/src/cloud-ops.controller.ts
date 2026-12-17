import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { CloudOpsService } from './cloud-ops.service.js';

@Controller('v1/cloud')
export class CloudOpsController {
  constructor(private readonly cloud: CloudOpsService) {}

  @Post('migrations/validate')
  validateMigration(@Body() body: { sql: string }) {
    return this.cloud.validateExpandContractSql(body.sql);
  }

  @Post('rollback')
  rollback() {
    return this.cloud.rollbackRevision();
  }

  @Post('flags')
  setFlag(@Body() body: { tenantSlug: string; flag: string; enabled: boolean }) {
    return this.cloud.setFeatureFlag(body.tenantSlug, body.flag, body.enabled);
  }

  @Get('flags/:tenantSlug/:flag')
  getFlag(@Param('tenantSlug') tenantSlug: string, @Param('flag') flag: string) {
    return { tenantSlug, flag, enabled: this.cloud.isFlagEnabled(tenantSlug, flag) };
  }

  @Get('secrets/mask')
  mask(@Query('value') value = '') {
    return { masked: this.cloud.maskGatewaySecret(value) };
  }
}
