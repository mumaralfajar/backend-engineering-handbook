// File: test/fungsional-immutability.test.ts
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  bekukanKonfigDalam,
  buatFilterHargaMin,
  hitungTotalFilterSen,
  pipe2,
  tambahTagNonDestruktif,
  terapkanDiskonCurry,
  type LayananBooking,
} from '../src/fungsional-immutability.ts';

describe('fungsional-immutability Modul 11', () => {
  it('HOF dan pure map/filter/reduce menghitung total tanpa mutasi input', () => {
    const daftar: readonly LayananBooking[] = [
      { id: '1', tenant: 'salon-melati-rekaan', hargaSen: 120_000, durasiMenit: 45, tag: ['spa'] },
      { id: '2', tenant: 'studio-senja-rekaan', hargaSen: 70_000, durasiMenit: 30, tag: ['cetak'] },
    ];
    const total = hitungTotalFilterSen(daftar, buatFilterHargaMin(100_000));
    assert.equal(total, 120_000);
    assert.equal(daftar.length, 2);
  });

  it('spread non-destruktif dan Object.freeze melindungi state', () => {
    const item: LayananBooking = { id: '1', tenant: 'salon-melati-rekaan', hargaSen: 100_000, durasiMenit: 30, tag: ['a'] };
    const baru = tambahTagNonDestruktif(item, 'b');
    assert.deepEqual(item.tag, ['a']);
    assert.deepEqual(baru.tag, ['a', 'b']);

    const beku = bekukanKonfigDalam('melati', ['X']);
    assert.throws(() => {
      (beku.kodeFitur as string[]).push('Y');
    }, TypeError);
  });

  it('currying dan pipe2 menyusun transformasi fungsional murni', () => {
    const hitung = pipe2(terapkanDiskonCurry(20), (x: number) => x + 10_000);
    assert.equal(hitung(100_000), 90_000);
  });
});
