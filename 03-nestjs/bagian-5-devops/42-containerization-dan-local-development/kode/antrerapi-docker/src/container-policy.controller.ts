import { Controller, Get } from '@nestjs/common';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ContainerPolicyService } from './container-policy.service.js';

@Controller()
export class ContainerPolicyController {
  constructor(private readonly policyService: ContainerPolicyService) {}

  @Get('health/live')
  live() {
    return { status: 'ok' };
  }

  @Get('health/ready')
  ready() {
    return {
      status: this.policyService.isShuttingDown() ? 'draining' : 'ready',
    };
  }

  @Get('v1/docker/audit')
  auditLocalArtifacts() {
    const root = process.cwd();
    const dockerfile = readFileSync(join(root, 'Dockerfile'), 'utf8');
    const dockerignore = readFileSync(join(root, '.dockerignore'), 'utf8');
    return this.policyService.auditContainerFiles(dockerfile, dockerignore);
  }
}
