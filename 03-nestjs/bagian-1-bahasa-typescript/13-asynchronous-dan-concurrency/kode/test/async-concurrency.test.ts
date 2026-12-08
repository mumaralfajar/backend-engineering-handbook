// File: test/async-concurrency.test.ts
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  bungkusCallbackAsync,
  hitungDiWorkerAsync,
  prosesDenganAbortAsync,
  ujiUrutanEventLoopAsync,
} from '../src/async-concurrency.ts';

describe('async-concurrency Modul 13', () => {
  it('urutan event loop menempatkan microtask & promise sebelum macrotask timer', async () => {
    const urutan = await ujiUrutanEventLoopAsync();
    assert.deepEqual(urutan, ['1_SYNC', '2_MICROTASK', '3_PROMISE', '4_MACROTASK']);
  });

  it('bungkusCallbackAsync dan AbortController bekerja deterministik', async () => {
    const ok = await bungkusCallbackAsync<number>((cb) => cb(null, 42));
    assert.equal(ok, 42);

    const ac = new AbortController();
    ac.abort();
    await assert.rejects(() => prosesDenganAbortAsync(['A'], ac.signal));
  });

  it('hitungDiWorkerAsync menghitung penjumlahan CPU-bound di worker thread terpisah', async () => {
    const sum = await hitungDiWorkerAsync(100);
    assert.equal(sum, 5050);
  });
});
