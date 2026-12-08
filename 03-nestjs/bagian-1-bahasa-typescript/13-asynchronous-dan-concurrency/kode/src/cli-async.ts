// File: src/cli-async.ts
import {
  bungkusCallbackAsync,
  hitungDiWorkerAsync,
  prosesDenganAbortAsync,
  ujiUrutanEventLoopAsync,
} from './async-concurrency.ts';

console.log('=== salon-melati-rekaan & studio-senja-rekaan — Async & Concurrency TS ===');

// 1. Event loop priority (Call stack -> Microtask -> Macrotask)
const urutan = await ujiUrutanEventLoopAsync();
console.log(`EventLoop=${urutan.join(' -> ')}`);

// 2. Callback -> Promise + Promise combinators (all, allSettled, race)
const hasilCallback = await bungkusCallbackAsync<string>((cb) => cb(null, 'SLOT_SIAP'));
const hasilAll = await Promise.all([Promise.resolve(10), Promise.resolve(20)]);
const hasilAllSettled = await Promise.allSettled([
  Promise.resolve('WA_OK'),
  Promise.reject(new Error('TIMEOUT')),
]);
const hasilRace = await Promise.race([
  new Promise<string>((r) => setTimeout(() => r('CEPAT'), 5)),
  new Promise<string>((r) => setTimeout(() => r('LAMBAT'), 60)),
]);
console.log(
  `Promises: cb=${hasilCallback} | all=${hasilAll[0] + hasilAll[1]} | settled=${hasilAllSettled.length} | race=${hasilRace}`,
);

// 3. AbortController cooperative cancellation
const controller = new AbortController();
controller.abort(new Error('KLIEN_PUTUS'));
let tertangkapAbort = false;
try {
  await prosesDenganAbortAsync(['A', 'B'], controller.signal);
} catch {
  tertangkapAbort = controller.signal.aborted;
}
console.log(`AbortController aborted=${tertangkapAbort}`);

// 4. Worker Threads offloading beban CPU-bound
const totalWorker = await hitungDiWorkerAsync(100);
console.log(`WorkerThreads sum(1..100)=${totalWorker}`);
