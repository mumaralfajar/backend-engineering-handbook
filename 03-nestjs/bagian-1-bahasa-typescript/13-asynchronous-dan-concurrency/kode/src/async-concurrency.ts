// File: src/async-concurrency.ts
import { Worker } from 'node:worker_threads';

// 1. Pembuktian urutan Event Loop: Sync (call stack) -> Microtask queue -> Macrotask (timer queue)
export function ujiUrutanEventLoopAsync(): Promise<readonly string[]> {
  return new Promise((resolve) => {
    const jejak: string[] = [];
    setTimeout(() => {
      jejak.push('4_MACROTASK');
      resolve(jejak);
    }, 0);
    queueMicrotask(() => jejak.push('2_MICROTASK'));
    void Promise.resolve().then(() => jejak.push('3_PROMISE'));
    jejak.push('1_SYNC');
  });
}

// 2. Mengubah gaya callback klasik menjadi Promise (menghindari callback hell)
export function bungkusCallbackAsync<T>(
  pemanggil: (cb: (err: Error | null, nilai?: T) => void) => void,
): Promise<T> {
  return new Promise((resolve, reject) => {
    pemanggil((err, nilai) => {
      if (err) reject(err);
      else resolve(nilai as T);
    });
  });
}

// 3. Kombinator Promise (all, allSettled, race) + AbortController pembatalan kooperatif
export async function prosesDenganAbortAsync(
  langkah: readonly string[],
  signal: AbortSignal,
): Promise<number> {
  let selesai = 0;
  for (const _item of langkah) {
    signal.throwIfAborted();
    await new Promise((r) => setTimeout(r, 5));
    selesai++;
  }
  return selesai;
}

// 4. Offload pekerjaan CPU-bound ke Worker Thread terpisah agar event loop tidak macet
export function hitungDiWorkerAsync(batas: number): Promise<number> {
  return new Promise((resolve, reject) => {
    const ekstensi = import.meta.url.endsWith('.ts') ? '.ts' : '.js';
    const workerUrl = new URL(`./worker-hitung${ekstensi}`, import.meta.url);
    const worker = new Worker(workerUrl, { workerData: { batas } });

    worker.once('message', (hasil: number) => resolve(hasil));
    worker.once('error', (err) => reject(err));
    worker.once('exit', (code) => {
      if (code !== 0) reject(new Error(`Worker berhenti dengan kode ${code}`));
    });
  });
}
