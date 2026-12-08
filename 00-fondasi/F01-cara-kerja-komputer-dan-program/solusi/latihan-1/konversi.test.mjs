// File: solusi/latihan-1/konversi.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dariDesimal, keDesimal } from './konversi.mjs';

test('cocok dengan konversi bawaan untuk 0..1000', () => {
  for (let n = 0; n <= 1000; n++) {
    for (const basis of [2, 16]) {
      const teks = dariDesimal(n, basis);
      assert.equal(teks, n.toString(basis).toUpperCase());
      assert.equal(keDesimal(teks, basis), n);
    }
  }
});

test('menolak input yang tidak sah', () => {
  assert.throws(() => keDesimal('102', 2), RangeError);
  assert.throws(() => keDesimal('', 16), RangeError);
  assert.throws(() => dariDesimal(-1, 2), RangeError);
});
