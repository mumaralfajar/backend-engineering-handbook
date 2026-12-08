// File: latihan-4/src/reminder-queue.ts
import {
  Inject,
  Injectable,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { correlation, outgoingHeaders } from './correlation.js';

export interface ReminderJob {
  bookingId: string;
  // ID ikut di payload karena konteks async tidak menyeberang antrean.
  requestId: string;
}

export const SEND_REMINDER = Symbol('SEND_REMINDER');

// Mewakili HTTP client ke service pengirim pengingat.
export type SendReminder = (bookingId: string, headers: Record<string, string>) => Promise<void>;

@Injectable()
export class ReminderQueue implements OnApplicationBootstrap, OnApplicationShutdown {
  // Konteks yang terlihat consumer sebelum dipulihkan, untuk dibuktikan di test.
  readonly contextsBeforeRestore: (string | undefined)[] = [];
  private readonly send: SendReminder;
  private readonly pending: ReminderJob[] = [];
  private wake: (() => void) | undefined;
  private running = false;

  constructor(@Inject(SEND_REMINDER) send: SendReminder) {
    this.send = send;
  }

  enqueue(bookingId: string): void {
    const requestId = correlation.getStore()?.requestId;
    if (!requestId) {
      throw new Error('enqueue harus dipanggil di dalam konteks request.');
    }
    this.pending.push({ bookingId, requestId });
    this.wake?.();
  }

  onApplicationBootstrap(): void {
    this.running = true;
    // Loop ini lahir saat startup, di luar konteks request mana pun.
    void this.consume();
  }

  onApplicationShutdown(): void {
    this.running = false;
    this.wake?.();
  }

  private async consume(): Promise<void> {
    while (this.running) {
      const job = this.pending.shift();
      if (!job) {
        await new Promise<void>((resolve) => {
          this.wake = resolve;
        });
        continue;
      }
      this.contextsBeforeRestore.push(correlation.getStore()?.requestId);
      // Contoh ini tidak menangani kegagalan kirim; antrean sungguhan perlu retry.
      await correlation.run({ requestId: job.requestId }, () =>
        this.send(job.bookingId, outgoingHeaders()),
      );
    }
  }
}
