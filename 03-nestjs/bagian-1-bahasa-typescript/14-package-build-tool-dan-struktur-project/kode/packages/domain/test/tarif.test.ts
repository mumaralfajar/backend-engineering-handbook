// File: packages/domain/test/tarif.test.ts
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { hitungTotalPaketSen } from '../src/tarif.ts';

describe('@rekaan/domain tarif', () => {
  it('menjumlahkan tarif dalam minor unit sen', () => {
    const total = hitungTotalPaketSen([
      { kode: 'SMR-CREAM', merek: 'salon-melati-rekaan', tarifSen: 15_000_00 },
      { kode: 'SSR-FOTO', merek: 'studio-senja-rekaan', tarifSen: 35_000_00 },
    ]);
    assert.equal(total, 50_000_00);
  });
});
