import { Injectable } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

@Injectable()
export class M4DevopsOpsService {
  private activeRevision = 'antrerapi-api-0002';
  private readonly previousRevision = 'antrerapi-api-0001';
  private requestCounter = 0;

  resolveTraceId(traceparent?: string): string {
    if (traceparent) {
      const parts = traceparent.split('-');
      if (parts.length >= 2 && /^[0-9a-f]{32}$/i.test(parts[1]!)) {
        return parts[1]!;
      }
    }
    return randomBytes(16).toString('hex');
  }

  traceBookingPipeline(traceId: string, bookingId: string) {
    this.requestCounter += 1;
    return {
      trace_id: traceId,
      bookingId,
      hops: ['http-api', 'prisma-db', 'bullmq-queue', 'nats-bus', 'notification-service'],
      logRedacted: true,
    };
  }

  formatRedMetrics(): string {
    return [
      '# HELP antrerapi_http_requests_total Total HTTP requests',
      '# TYPE antrerapi_http_requests_total counter',
      `antrerapi_http_requests_total ${this.requestCounter}`,
    ].join('\n');
  }

  verifyDevopsArtifacts() {
    const kodeRoot = process.cwd();
    const capstoneRoot = join(kodeRoot, '..');
    const dockerfilePath = join(kodeRoot, 'Dockerfile');
    const dockerignorePath = join(kodeRoot, '.dockerignore');
    const helmPath = join(capstoneRoot, 'deploy', 'helm', 'antrerapi', 'values.yaml');
    const tfPath = join(capstoneRoot, 'deploy', 'terraform', 'main.tf');
    const runbookPath = join(capstoneRoot, 'docs', 'runbooks', 'm4-operasi-dan-insiden.md');

    const filesExist = [dockerfilePath, dockerignorePath, helmPath, tfPath, runbookPath].every((p) => existsSync(p));
    const dockerfile = existsSync(dockerfilePath) ? readFileSync(dockerfilePath, 'utf8') : '';
    const helm = existsSync(helmPath) ? readFileSync(helmPath, 'utf8') : '';
    const tf = existsSync(tfPath) ? readFileSync(tfPath, 'utf8') : '';

    return {
      filesExist,
      dockerMultiStageNonRoot: /AS\s+builder/i.test(dockerfile) && /USER\s+node/i.test(dockerfile),
      helmSplitsApiAndWorker: helm.includes('separateDeployment: true') && helm.includes('runAsNonRoot: true'),
      terraformHasCloudRunAndSecretManager:
        tf.includes('google_cloud_run_v2_service')
        && tf.includes('google_cloud_run_v2_worker_pool')
        && tf.includes('google_secret_manager_secret'),
    };
  }

  checkExpandContract(sql: string) {
    const destructive = /\b(DROP\s+COLUMN|RENAME\s+COLUMN)\b/i.test(sql);
    return { safe: !destructive };
  }

  rollbackCloudRun() {
    const from = this.activeRevision;
    this.activeRevision = this.previousRevision;
    return { activeRevision: this.activeRevision, rolledBackFrom: from, trafficPct: 100 };
  }

  maskSecret(raw: string): string {
    if (raw.length <= 4) return '****';
    return '*'.repeat(raw.length - 4) + raw.slice(-4);
  }
}
