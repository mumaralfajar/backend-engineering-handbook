import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { urutDanRingkasSlot, type SlotTuple } from './ringkas-antrean.ts';

describe('latihan-1 ringkas-antrean', () => {
  it('mengurutkan tuple berdasarkan tarif tanpa memutasi input', () => {
    const asal: readonly SlotTuple[] = [
      ['CREAMBATH', 200_000_00],
      ['POTONG', 85_000_00],
    ];
    const res = urutDanRingkasSlot(asal);
    assert.equal(asal[0][0], 'CREAMBATH');
    assert.equal(res.terurutNaik[0][0], 'POTONG');
    assert.equal(res.totalSen, 285_000_00);
  });
});
