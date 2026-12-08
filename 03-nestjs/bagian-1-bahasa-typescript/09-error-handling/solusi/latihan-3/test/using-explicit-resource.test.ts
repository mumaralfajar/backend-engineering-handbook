import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  jalankanAsyncDispose,
  jalankanDenganKunci,
} from '../src/using-explicit-resource.ts';

describe('latihan-3 using-explicit-resource', () => {
  it('using dan await using tetap memanggil dispose walaupun melempar error', async () => {
    const syncLog: string[] = [];
    assert.throws(() => jalankanDenganKunci(syncLog, true), /Gagal di dalam blok/);
    assert.deepEqual(syncLog, ['MASUK', 'DISPOSED']);

    const asyncLog: string[] = [];
    await jalankanAsyncDispose(asyncLog);
    assert.deepEqual(asyncLog, ['KERJA_ASYNC', 'ASYNC_DISPOSED']);
  });
});
