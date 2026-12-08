// File: kode/src/jalankan-di-worker.mjs
import { Worker } from 'node:worker_threads';

export function hitungPrimaDiWorker(batas) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./worker-prima.mjs', import.meta.url), {
      workerData: { batas },
    });
    worker.once('message', resolve);
    worker.once('error', reject);
    worker.once('exit', (kode) => {
      // Tidak berpengaruh bila Promise sudah selesai lewat 'message'.
      if (kode !== 0) reject(new Error(`Worker berhenti dengan kode ${kode}`));
    });
  });
}
