import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buatKonfigShallow,
  hitungTotalPaket,
  TARIF_PAKET,
} from '../src/konfigurasi-beku.ts';

describe('latihan-3 konfigurasi-beku', () => {
  it('Record + as const menjaga kelengkapan semua paket studio', () => {
    assert.equal(TARIF_PAKET.MASTERING, 450_000_00);
    assert.equal(hitungTotalPaket(['DASAR', 'REKAMAN']), 850_000_00);
  });

  it('Object.freeze shallow menolak mutasi top-level tapi array bersarang tetap mutable', () => {
    const cfg = buatKonfigShallow();
    assert.throws(() => {
      (cfg as { tenant: string }).tenant = 'ubah';
    }, TypeError);
    cfg.tag.push('podcast');
    assert.deepEqual(cfg.tag, ['audio', 'podcast']);
  });
});
