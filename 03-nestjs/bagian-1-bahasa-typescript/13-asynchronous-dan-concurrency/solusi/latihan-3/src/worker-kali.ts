import { parentPort, workerData } from 'node:worker_threads';

const arr = workerData as readonly number[];
const total = arr.reduce((a, b) => a + b, 0);
parentPort?.postMessage(total);
