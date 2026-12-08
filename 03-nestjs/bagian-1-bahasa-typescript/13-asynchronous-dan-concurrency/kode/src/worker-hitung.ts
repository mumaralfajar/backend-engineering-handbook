// File: src/worker-hitung.ts
import { parentPort, workerData } from 'node:worker_threads';

interface InputHitung {
  readonly batas: number;
}

const masukan = workerData as InputHitung;
let akumulator = 0;
for (let i = 1; i <= masukan.batas; i++) {
  akumulator += i;
}
parentPort?.postMessage(akumulator);
