import { Injectable, OnModuleDestroy } from '@nestjs/common';

export interface ContainerAuditResult {
  multiStage: boolean;
  nonRootUser: boolean;
  frozenLockfile: boolean;
  noLatestTag: boolean;
  ignoresEnvAndNodeModules: boolean;
  compliant: boolean;
}

@Injectable()
export class ContainerPolicyService implements OnModuleDestroy {
  private shuttingDown = false;

  onModuleDestroy() {
    this.shuttingDown = true;
  }

  isShuttingDown(): boolean {
    return this.shuttingDown;
  }

  auditContainerFiles(dockerfile: string, dockerignore: string): ContainerAuditResult {
    const multiStage = /FROM\s+.+\s+AS\s+builder/i.test(dockerfile) && /FROM\s+.+\s+AS\s+runner/i.test(dockerfile);
    const nonRootUser = /USER\s+node/i.test(dockerfile);
    const frozenLockfile = dockerfile.includes('--frozen-lockfile');
    const noLatestTag = !/FROM\s+[^\s]+:latest/i.test(dockerfile);
    const ignoresEnvAndNodeModules =
      dockerignore.includes('node_modules') && dockerignore.includes('.env') && dockerignore.includes('.git');

    return {
      multiStage,
      nonRootUser,
      frozenLockfile,
      noLatestTag,
      ignoresEnvAndNodeModules,
      compliant: multiStage && nonRootUser && frozenLockfile && noLatestTag && ignoresEnvAndNodeModules,
    };
  }
}
