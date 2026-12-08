// File: solusi/latihan-4/kalkulator.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { interpretasi, kompilasi } from './kalkulator.mjs';

const SUMBER = 'harga jumlah * ongkir +';
const variabel = { harga: 15000, jumlah: 3, ongkir: 9000 };

test('keduanya memberi hasil yang sama', () => {
  assert.equal(interpretasi(SUMBER, variabel), 54000);
  assert.equal(kompilasi(SUMBER)(variabel), 54000);
  assert.equal(kompilasi('10 3 -')({}), 7);
});

test('compiler menemukan kesalahan struktur sebelum dijalankan', () => {
  assert.throws(() => kompilasi('1 +'), SyntaxError);
  assert.throws(() => kompilasi('1 2'), SyntaxError);
  assert.throws(() => kompilasi(''), SyntaxError);
  assert.throws(() => kompilasi('2.5'), SyntaxError);
  assert.throws(() => interpretasi('1 2 /', {}), SyntaxError);
});

test('interpreter baru menemukan kesalahan saat sampai di sana', () => {
  assert.throws(() => interpretasi('x 1 +', {}), ReferenceError);
  const program = kompilasi('x 1 +'); // belum error
  assert.throws(() => program({}), ReferenceError);
});
