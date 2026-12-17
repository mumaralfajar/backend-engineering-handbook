import { Body, Controller, Get, Header, Headers, Post, Query } from '@nestjs/common';
import { M4DevopsOpsService } from './m4-devops-ops.service.js';

@Controller('v1/m4')
export class M4Controller {
  constructor(private readonly m4: M4DevopsOpsService) {}

  @Get('health/live')
  live() {
    return { status: 'ok' };
  }

  @Get('health/ready')
  ready() {
    return { status: 'ok', dependencies: { postgres: 'up', redis: 'up', nats: 'up' } };
  }

  @Get('metrics')
  @Header('Content-Type', 'text/plain; version=0.0.4')
  metrics() {
    return this.m4.formatRedMetrics();
  }

  @Post('trace/booking-flow')
  traceFlow(@Headers('traceparent') traceparent: string | undefined, @Body() body: { bookingId: string }) {
    const traceId = this.m4.resolveTraceId(traceparent);
    return this.m4.traceBookingPipeline(traceId, body.bookingId);
  }

  @Get('ops/verify-artifacts')
  verifyArtifacts() {
    return this.m4.verifyDevopsArtifacts();
  }

  @Post('ops/migrations/check')
  checkMigration(@Body() body: { sql: string }) {
    return this.m4.checkExpandContract(body.sql);
  }

  @Post('ops/rollback')
  rollback() {
    return this.m4.rollbackCloudRun();
  }

  @Get('ops/secrets/mask')
  maskSecret(@Query('value') value = '') {
    return { masked: this.m4.maskSecret(value) };
  }
}
