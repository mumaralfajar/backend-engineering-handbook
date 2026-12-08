// File: solusi/latihan-5/paralel.mjs
import { Worker } from 'node:worker_threads';

function jalankanWorker(workerData) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./worker.mjs', import.meta.url), { workerData });
    worker.once('message', resolve);
    worker.once('error', reject);
    worker.once('exit', (kode) => {
      if (kode !== 0) reject(new Error(`Worker berhenti dengan kode ${kode}`));
    });
  });
}

export async function hitungPrimaParalel(batas, jumlahWorker) {
  if (!Number.isInteger(jumlahWorker) || jumlahWorker < 1) {
    throw new RangeError('jumlahWorker minimal 1');
  }
  // Setiap worker mendapat bagiannya sendiri. Tidak ada memory yang dibagi.
  const hasil = await Promise.all(
    Array.from({ length: jumlahWorker }, (_, i) =>
      jalankanWorker({ indeks: i, jumlahWorker, batas }),
    ),
  );
  return hasil.reduce((total, n) => total + n, 0);
}
