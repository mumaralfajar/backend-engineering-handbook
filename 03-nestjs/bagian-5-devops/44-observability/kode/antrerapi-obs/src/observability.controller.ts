import { Body, Controller, Get, Header, Headers, Post, Query } from '@nestjs/common';
import { ObservabilityService } from './observability.service.js';

@Controller()
export class ObservabilityController {
  constructor(private readonly obs: ObservabilityService) {}

  @Get('health/live')
  live() {
    return { status: 'ok' };
  }

  @Get('health/ready')
  ready() {
    return { status: 'ok', checks: { postgres: 'up', redis: 'up' } };
  }

  @Post('v1/obs/bookings/trace')
  traceBooking(
    @Headers('traceparent') traceparent: string | undefined,
    @Body() body: { tenantSlug: string; phone?: string },
  ) {
    const traceId = this.obs.resolveTraceId(traceparent);
    const log = this.obs.recordRedactedLog(traceId, 'Booking diproses', body);
    return { traceId, log };
  }

  @Get('metrics')
  @Header('Content-Type', 'text/plain; version=0.0.4')
  metrics() {
    return this.obs.formatPrometheusMetrics();
  }

  @Get('v1/obs/slo-burn-rate')
  burnRate(@Query('slo') slo = '99.5', @Query('errorRate') errorRate = '0.2') {
    return this.obs.calculateBurnRate(Number(slo), Number(errorRate));
  }
}
