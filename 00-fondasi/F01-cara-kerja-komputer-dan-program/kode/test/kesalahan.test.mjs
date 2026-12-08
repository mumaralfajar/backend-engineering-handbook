// File: kode/test/kesalahan.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gabungBenar, gabungSalah, muatBenar, muatSalah, setorBenar, setorSalah } from '../src/kesalahan.mjs';

// "é" terdiri dari 2 byte; potongan pertama berhenti di tengahnya.
const byte = Buffer.from('René', 'utf8');
const potongan = [byte.subarray(0, 4), byte.subarray(4)];

test('decode per potongan merusak karakter', () => {
  assert.notEqual(gabungSalah(potongan), 'René');
  assert.ok(gabungSalah(potongan).includes('\uFFFD'));
  assert.equal(gabungBenar(potongan), 'René');
});

test('batas byte harus dihitung dalam byte', () => {
  assert.equal(muatSalah('René', 4), true);
  assert.equal(muatBenar('René', 4), false);
});

test('assignment object tidak menyalin', () => {
  const asal = { saldo: 100 };
  setorSalah(asal, 50);
  assert.equal(asal.saldo, 150);

  const lain = { saldo: 100 };
  assert.equal(setorBenar(lain, 50).saldo, 150);
  assert.equal(lain.saldo, 100);
});
