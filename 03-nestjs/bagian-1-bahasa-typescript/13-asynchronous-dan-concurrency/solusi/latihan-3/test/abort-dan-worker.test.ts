import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { jalankanDenganAbort, jumlahDiWorker } from '../src/abort-dan-worker.ts';

describe('latihan-3 AbortController & Worker Threads', () => {
  it('membatalkan operasi lewat signal dan menghitung di worker thread', async () => {
    const ac = new AbortController();
    assert.equal(await jalankanDenganAbort(ac.signal), 'SELESAI');
    ac.abort();
    await assert.rejects(() => jalankanDenganAbort(ac.signal));

    const total = await jumlahDiWorker([10, 20, 30]);
    assert.equal(total, 60);
  });
});
