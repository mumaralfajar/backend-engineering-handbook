import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { M3ArchitectureDddService } from './m3-architecture-ddd.service.js';
import { M3MicroGqlPerfService } from './m3-micro-gql-perf.service.js';

@Controller('v1/m3')
export class M3Controller {
  private readonly archDdd: M3ArchitectureDddService;
  private readonly microGqlPerf: M3MicroGqlPerfService;

  constructor(archDdd: M3ArchitectureDddService, microGqlPerf: M3MicroGqlPerfService) {
    this.archDdd = archDdd;
    this.microGqlPerf = microGqlPerf;
  }

  @Post('aggregates/bookings/:id/reschedule')
  reschedule(@Param('id') id: string, @Body() body: { startsAt: string; endsAt: string; now: string }) {
    return this.archDdd.rescheduleAggregate(id, body.startsAt, body.endsAt, body.now);
  }

  @Post('cqrs/events')
  projectEvent(@Body() body: { eventId: string; tenantId: string; revenueIdr: number }) {
    return this.archDdd.projectDashboardEvent(body.eventId, body.tenantId, body.revenueIdr);
  }

  @Get('dashboard/:tenantId')
  getDashboard(@Param('tenantId') tenantId: string) {
    return this.archDdd.getDashboardView(tenantId);
  }

  @Post('saga/upgrade')
  upgradeSaga(@Body() body: { tenantId: string; failEntitlement?: boolean }) {
    return this.microGqlPerf.runUpgradeSaga(body.tenantId, body.failEntitlement ?? false);
  }

  @Post('graphql-dashboard')
  async graphqlDashboard() {
    return this.microGqlPerf.graphqlDashboard50Bookings();
  }
}
