import { Worker } from 'node:worker_threads';

export async function jalankanDenganAbort(signal: AbortSignal): Promise<string> {
  signal.throwIfAborted();
  await Promise.resolve();
  signal.throwIfAborted();
  return 'SELESAI';
}

export function jumlahDiWorker(angka: readonly number[]): Promise<number> {
  return new Promise((resolve, reject) => {
    const ext = import.meta.url.endsWith('.ts') ? '.ts' : '.js';
    const w = new Worker(new URL(`./worker-kali${ext}`, import.meta.url), { workerData: angka });
    w.once('message', (v: number) => resolve(v));
    w.once('error', reject);
  });
}
