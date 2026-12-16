import { Body, Controller, Post } from '@nestjs/common';
import { GqlRtService } from './gql-rt.service.js';

@Controller()
export class GqlRtController {
  private readonly svc: GqlRtService;

  constructor(svc: GqlRtService) {
    this.svc = svc;
  }

  @Post('graphql')
  async graphqlDashboard(@Body() body: { count?: number }) {
    return this.svc.queryDashboardWithDataLoader(body.count ?? 50);
  }

  @Post('v1/rt/broadcast')
  broadcast(@Body() body: { tenantId: string; event: string }) {
    return this.svc.broadcastToTenantRoom(body.tenantId, body.event);
  }
}
