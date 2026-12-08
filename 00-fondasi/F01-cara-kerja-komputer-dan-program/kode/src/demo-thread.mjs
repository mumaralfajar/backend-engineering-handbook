// File: kode/src/demo-thread.mjs
import { threadId } from 'node:worker_threads';
import { hitungPrima } from './prima.mjs';
import { hitungPrimaDiWorker } from './jalankan-di-worker.mjs';

const BATAS = 5_000_000;

// "Detak" setiap 100 ms mewakili pekerjaan lain, misalnya request pengguna lain.
async function ukur(label, kerja) {
  let detak = 0;
  const timer = setInterval(() => detak++, 100);
  const mulai = performance.now();
  const hasil = await kerja();
  const lama = Math.round(performance.now() - mulai);
  clearInterval(timer);
  console.log(`${label}: ${hasil} bilangan prima, ${lama} ms, detak=${detak}`);
}

console.log(`main thread: pid=${process.pid}, threadId=${threadId}`);

// Salah: ada kata async, tetapi hitungannya tetap di main thread.
await ukur('di main thread  ', async () => hitungPrima(BATAS));

await ukur('di worker thread', async () => {
  const pesan = await hitungPrimaDiWorker(BATAS);
  console.log(`worker thread: pid=${pesan.pid}, threadId=${pesan.threadId}`);
  return pesan.jumlah;
});
