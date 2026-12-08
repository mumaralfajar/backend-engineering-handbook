// File: solusi/latihan-5/worker.mjs
import { parentPort, workerData } from 'node:worker_threads';
import { hitungBagian } from './prima.mjs';

const { indeks, jumlahWorker, batas } = workerData;
parentPort.postMessage(hitungBagian(indeks, jumlahWorker, batas));
