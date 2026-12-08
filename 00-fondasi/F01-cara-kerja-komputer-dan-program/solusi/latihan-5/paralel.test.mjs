// File: solusi/latihan-5/paralel.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hitungPrimaParalel } from './paralel.mjs';

test('hasil sama berapa pun jumlah worker', async () => {
  for (const jumlahWorker of [1, 2, 3, 4, 7]) {
    assert.equal(await hitungPrimaParalel(10_000, jumlahWorker), 1229);
  }
});

test('menolak jumlah worker tidak sah', async () => {
  await assert.rejects(hitungPrimaParalel(100, 0), RangeError);
});
