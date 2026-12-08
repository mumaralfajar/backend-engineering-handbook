import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { hitungTotalItem, type ItemInvoice } from '../src/kontrak-dto.ts';

describe('latihan-3 kontrak-dto', () => {
  it('object literal langsung memenuhi interface tanpa overhead class', () => {
    const items: readonly ItemInvoice[] = [
      { kode: 'MLT-1', kategori: 'RAMBUT', nominalSen: 150_000_00 },
      { kode: 'SNJ-1', kategori: 'AUDIO', nominalSen: 350_000_00 },
    ];
    assert.equal(hitungTotalItem(items), 500_000_00);
  });
});
