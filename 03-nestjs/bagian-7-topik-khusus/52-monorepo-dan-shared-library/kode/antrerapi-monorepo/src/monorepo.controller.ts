import { Body, Controller, Post } from '@nestjs/common';
import { MonorepoGraphService, type WorkspaceGraph } from './monorepo-graph.service.js';

@Controller('monorepo')
export class MonorepoController {
  constructor(private readonly service: MonorepoGraphService) {}

  @Post('affected')
  affected(@Body() body: { graph: WorkspaceGraph; changedPackages: string[] }) {
    return {
      violations: this.service.validateDependencyBoundaries(body.graph),
      cycles: this.service.detectCycles(body.graph),
      affectedApps: this.service.computeAffectedApps(body.graph, body.changedPackages),
    };
  }

  @Post('envelope/validate')
  validateEnvelope(@Body() body: unknown) {
    return this.service.parseSharedEventEnvelope(body);
  }
}
