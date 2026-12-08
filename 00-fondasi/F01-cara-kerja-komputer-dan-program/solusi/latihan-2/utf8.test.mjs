// File: solusi/latihan-2/utf8.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { encodeCodePoint } from './utf8.mjs';

const pembanding = (cp) => Array.from(new TextEncoder().encode(String.fromCodePoint(cp)));

test('sama dengan TextEncoder di setiap batas rentang', () => {
  for (const cp of [0, 0x7f, 0x80, 0x7ff, 0x800, 0xd7ff, 0xe000, 0xffff, 0x10000, 0x10ffff]) {
    assert.deepEqual(encodeCodePoint(cp), pembanding(cp), `U+${cp.toString(16)}`);
  }
});

test('menolak surrogate dan nilai di luar Unicode', () => {
  assert.throws(() => encodeCodePoint(0xd800), RangeError);
  assert.throws(() => encodeCodePoint(0x110000), RangeError);
});
