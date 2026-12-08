// File: solusi/latihan-5/ukur.mjs
import { availableParallelism } from 'node:os';
import { hitungPrimaParalel } from './paralel.mjs';

console.log('thread yang bisa berjalan bersamaan:', availableParallelism());
for (const jumlahWorker of [1, 2, 4, 8]) {
  const mulai = performance.now();
  const jumlah = await hitungPrimaParalel(5_000_000, jumlahWorker);
  console.log(`worker=${jumlahWorker}: ${jumlah} prima, ${Math.round(performance.now() - mulai)} ms`);
}
