// File: solusi/latihan-3/potong.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { potongSesuaiByte } from './potong.mjs';

test('tidak membelah karakter multi-byte', () => {
  assert.equal(potongSesuaiByte('René', 4), 'Ren');
  assert.equal(potongSesuaiByte('René', 5), 'René');
  assert.equal(potongSesuaiByte('ab😀', 5), 'ab');
  assert.equal(potongSesuaiByte('ab😀', 6), 'ab😀');
  assert.equal(potongSesuaiByte('Budi', 0), '');
});

test('hasil tidak pernah melebihi batas dan tetap UTF-8 utuh', () => {
  const teks = 'Siti é € 😀';
  for (let maks = 0; maks <= 20; maks++) {
    const hasil = potongSesuaiByte(teks, maks);
    assert.ok(Buffer.byteLength(hasil) <= maks);
    assert.ok(teks.startsWith(hasil));
    assert.ok(hasil.isWellFormed());
  }
});
