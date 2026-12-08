import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  ambilTagSesi,
  buatKatalogMap,
  simpanTagSesi,
  type SesiKlien,
} from '../src/peta-layanan.ts';

describe('latihan-2 peta-layanan', () => {
  it('Map tidak menganggap key prototype sebagai isi katalog', () => {
    const map = buatKatalogMap([['MIXING', 300_000_00]]);
    assert.equal(map.has('constructor'), false);
    assert.equal(map.get('MIXING'), 300_000_00);
  });

  it('WeakMap menyimpan tag terdeduplikasi untuk objek sesi', () => {
    const sesi: SesiKlien = { id: 'SES-01' };
    simpanTagSesi(sesi, ['vip', 'studio', 'vip']);
    assert.deepEqual(ambilTagSesi(sesi), ['studio', 'vip']);
  });
});
