import { BadRequestException, Injectable } from '@nestjs/common';

export type WorkloadKind = 'webhook-receiver' | 'bullmq-worker' | 'nats-consumer' | 'socketio-realtime';

@Injectable()
export class ServerlessBootstrapService {
  private initPromise: Promise<{ bootCount: number }> | null = null;
  private bootCounter = 0;

  async getOrInitHandler(): Promise<{ bootCount: number; coldStart: boolean }> {
    if (!this.initPromise) {
      this.initPromise = Promise.resolve().then(() => {
        this.bootCounter++;
        return { bootCount: this.bootCounter };
      });
      const res = await this.initPromise;
      return { bootCount: res.bootCount, coldStart: true };
    }
    const res = await this.initPromise;
    return { bootCount: res.bootCount, coldStart: false };
  }

  recommendRuntime(kind: WorkloadKind): 'cloud-run-functions' | 'cloud-run-worker-pool' | 'cloud-run-service-min1' {
    switch (kind) {
      case 'webhook-receiver':
        return 'cloud-run-functions';
      case 'bullmq-worker':
      case 'nats-consumer':
        return 'cloud-run-worker-pool';
      case 'socketio-realtime':
        return 'cloud-run-service-min1';
    }
  }

  validateDbConnectionBudget(maxInstances: number, poolPerInstance: number, dbMaxConnections: number) {
    const worstCase = maxInstances * poolPerInstance;
    if (worstCase > dbMaxConnections) {
      throw new BadRequestException(
        `Anggaran koneksi (${worstCase}) melebihi batas DB (${dbMaxConnections}); gunakan pooler atau turunkan maxInstances`,
      );
    }
    return { worstCase, dbMaxConnections, safe: true };
  }
}
