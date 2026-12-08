import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { formatLabelDanRupiah } from './format-teks-id.ts';

describe('latihan-1 format-teks-id', () => {
  it('merapikan teks dengan padStart dan menghitung grafem emoji', () => {
    const res = formatLabelDanRupiah('  café\u{1F487} ', 9, 250_000);
    assert.equal(res.panjangGrafem, 5);
    assert.match(res.kode, /-0009$/);
    assert.match(res.tampilId, /250\.000/);
  });
});
