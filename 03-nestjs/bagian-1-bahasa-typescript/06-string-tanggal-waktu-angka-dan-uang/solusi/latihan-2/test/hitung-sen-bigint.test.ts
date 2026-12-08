import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { hitungTotalDenganPpnSen } from '../src/hitung-sen-bigint.ts';

describe('latihan-2 hitung-sen-bigint', () => {
  it('menghitung PPN 11% eksak pada minor unit sen tanpa error float', () => {
    assert.notEqual(0.1 + 0.2, 0.3);
    const res = hitungTotalDenganPpnSen(100_000_50n, 11n);
    assert.equal(res.ppnSen, 11_000_06n);
    assert.equal(res.totalSen, 111_000_56n);
  });
});
