// File: kode/src/worker-prima.mjs
import { parentPort, threadId, workerData } from 'node:worker_threads';
import { hitungPrima } from './prima.mjs';

parentPort.postMessage({
  jumlah: hitungPrima(workerData.batas),
  threadId,
  pid: process.pid,
});
