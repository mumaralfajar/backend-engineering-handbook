// File: kode/test/thread.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { threadId } from 'node:worker_threads';
import { hitungPrima } from '../src/prima.mjs';
import { hitungPrimaDiWorker } from '../src/jalankan-di-worker.mjs';
import { hitungBersama } from '../src/counter.mjs';

test('worker: thread berbeda, process sama, hasil sama', async () => {
  const pesan = await hitungPrimaDiWorker(10_000);
  assert.equal(pesan.jumlah, hitungPrima(10_000));
  assert.equal(pesan.jumlah, 1229);
  assert.equal(pesan.pid, process.pid);
  assert.notEqual(pesan.threadId, threadId);
});

test('Atomics menjaga counter bersama tetap tepat', async () => {
  const hasil = await hitungBersama({ jumlahWorker: 4, pengulangan: 100_000, pakaiAtomics: true });
  assert.equal(hasil, 400_000);
});
