import { Inject, Injectable, type OnApplicationShutdown } from '@nestjs/common';

export const JOB_CLOCK = Symbol('JOB_CLOCK');

export interface QueuedJob {
  id: string;
  name: string;
  payload: Record<string, unknown>;
  runAtMs: number;
  attempts: number;
  maxAttempts: number;
  baseDelayMs: number;
  status: 'DELAYED' | 'COMPLETED' | 'DLQ' | 'CANCELLED';
  lastError?: string;
}

@Injectable()
export class JobQueueService implements OnApplicationShutdown {
  private readonly jobs = new Map<string, QueuedJob>();
  private readonly completedIds: string[] = [];
  private readonly dlq: QueuedJob[] = [];
  private shuttingDown = false;

  constructor(@Inject(JOB_CLOCK) private readonly clock: () => Date) {}

  enqueueDelayed(input: {
    id: string;
    name: string;
    payload: Record<string, unknown>;
    delayMs: number;
    maxAttempts?: number;
    baseDelayMs?: number;
  }): QueuedJob {
    if (this.shuttingDown) {
      throw new Error('Worker sedang shutdown; job baru ditolak.');
    }
    const job: QueuedJob = {
      id: input.id,
      name: input.name,
      payload: input.payload,
      runAtMs: this.clock().getTime() + input.delayMs,
      attempts: 0,
      maxAttempts: input.maxAttempts ?? 3,
      baseDelayMs: input.baseDelayMs ?? 1000,
      status: 'DELAYED',
    };
    this.jobs.set(job.id, job);
    return job;
  }

  cancelJob(jobId: string): boolean {
    const job = this.jobs.get(jobId);
    if (!job || job.status !== 'DELAYED') return false;
    job.status = 'CANCELLED';
    this.jobs.delete(jobId);
    return true;
  }

  tickDueJobs(handler: (job: QueuedJob) => void): { executed: string[]; retried: string[]; movedToDlq: string[] } {
    const now = this.clock().getTime();
    const executed: string[] = [];
    const retried: string[] = [];
    const movedToDlq: string[] = [];

    for (const job of Array.from(this.jobs.values())) {
      if (job.status !== 'DELAYED' || job.runAtMs > now) continue;

      job.attempts += 1;
      try {
        handler(job);
        job.status = 'COMPLETED';
        this.completedIds.push(job.id);
        this.jobs.delete(job.id);
        executed.push(job.id);
      } catch (err) {
        job.lastError = err instanceof Error ? err.message : 'Unknown error';
        if (job.attempts >= job.maxAttempts) {
          job.status = 'DLQ';
          this.dlq.push({ ...job });
          this.jobs.delete(job.id);
          movedToDlq.push(job.id);
        } else {
          const backoffMs = job.baseDelayMs * 2 ** (job.attempts - 1);
          job.runAtMs = now + backoffMs;
          retried.push(job.id);
        }
      }
    }

    return { executed, retried, movedToDlq };
  }

  getSummary() {
    return {
      delayed: Array.from(this.jobs.values()),
      completedIds: [...this.completedIds],
      dlq: [...this.dlq],
      shuttingDown: this.shuttingDown,
    };
  }

  reset(): void {
    this.jobs.clear();
    this.completedIds.length = 0;
    this.dlq.length = 0;
    this.shuttingDown = false;
  }

  onApplicationShutdown(): void {
    this.shuttingDown = true;
  }
}
