// File: kode/test/angka-teks.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toBinary, toHex } from '../src/angka.mjs';
import { rincianUtf8, ukuranByte } from '../src/teks.mjs';

test('satu byte ditulis 8 digit biner dan 2 digit heks', () => {
  assert.equal(toBinary(200), '11001000');
  assert.equal(toHex(200), 'C8');
  assert.equal(toBinary(0), '00000000');
  assert.equal(toHex(10), '0A');
});

test('UTF-8 memakai 1 sampai 4 byte per code point', () => {
  assert.deepEqual(
    rincianUtf8('Aé€😀').map((r) => r.byte),
    ['41', 'C3 A9', 'E2 82 AC', 'F0 9F 98 80'],
  );
});

test('length berbeda dari jumlah byte', () => {
  assert.equal('René'.length, 4);
  assert.equal(ukuranByte('René'), 5);
  assert.equal('😀'.length, 2);
  assert.equal(ukuranByte('😀'), 4);
});
