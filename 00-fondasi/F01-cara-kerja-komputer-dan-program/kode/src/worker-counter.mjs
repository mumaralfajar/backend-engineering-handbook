// File: kode/src/worker-counter.mjs
import { workerData } from 'node:worker_threads';

const { memory, pengulangan, pakaiAtomics } = workerData;
const data = new Int32Array(memory); // [0] = aba-aba mulai, [1] = counter

Atomics.wait(data, 0, 0); // tunggu aba-aba agar semua worker berjalan bersamaan

for (let i = 0; i < pengulangan; i++) {
  if (pakaiAtomics) {
    Atomics.add(data, 1, 1); // baca-tambah-tulis sebagai satu langkah utuh
  } else {
    data[1] = data[1] + 1; // tiga langkah yang bisa disela thread lain
  }
}
