// File: kode/src/counter.mjs
import { once } from 'node:events';
import { Worker } from 'node:worker_threads';

export async function hitungBersama({ jumlahWorker, pengulangan, pakaiAtomics }) {
  const memory = new SharedArrayBuffer(2 * Int32Array.BYTES_PER_ELEMENT);
  const data = new Int32Array(memory);

  const workers = Array.from(
    { length: jumlahWorker },
    () =>
      new Worker(new URL('./worker-counter.mjs', import.meta.url), {
        workerData: { memory, pengulangan, pakaiAtomics },
      }),
  );
  const selesai = workers.map((worker) => once(worker, 'exit'));
  await Promise.all(workers.map((worker) => once(worker, 'online')));

  Atomics.store(data, 0, 1);
  Atomics.notify(data, 0);

  await Promise.all(selesai);
  return data[1];
}
