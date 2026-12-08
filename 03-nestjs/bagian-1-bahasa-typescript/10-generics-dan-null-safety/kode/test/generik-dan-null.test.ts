// File: test/generik-dan-null.test.ts
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  adalahBookingVip,
  ambilProperti,
  deskripsiBooking,
  formatCatatanAman,
  GudangCache,
  hitungDurasiEfektif,
  type LayananTenant,
} from '../src/generik-dan-null.ts';

describe('generik-dan-null Modul 10', () => {
  it('GudangCache dan ambilProperti menjaga keamanan tipe generik & keyof', () => {
    const cache = new GudangCache<string, LayananTenant>();
    const entri: LayananTenant = { id: 'SNJ-01', nama: 'Foto Keluarga', hargaSen: 500_000 };
    cache.simpan(entri.id, entri);
    const ditemukan = cache.ambil('SNJ-01');
    assert.ok(ditemukan);
    assert.equal(ambilProperti(ditemukan, 'nama'), 'Foto Keluarga');
  });

  it('hitungDurasiEfektif mempertahankan 0 dan mengganti null/undefined', () => {
    assert.equal(hitungDurasiEfektif(0, 60), 0);
    assert.equal(hitungDurasiEfektif(null, 60), 60);
    assert.equal(hitungDurasiEfektif(undefined, 60), 60);
    assert.equal(formatCatatanAman(undefined), 'TANPA_CATATAN');
  });

  it('adalahBookingVip menyempitkan unknown dan deskripsiBooking exhaustive', () => {
    const valid: unknown = {
      jenis: 'VIP',
      pelanggan: 'Dina',
      ruangPrivat: 'R-02',
      bonusMinuman: 'Matcha',
    };
    const tidakValid: unknown = { jenis: 'VIP', pelanggan: 123 };

    assert.equal(adalahBookingVip(valid), true);
    assert.equal(adalahBookingVip(tidakValid), false);
    if (adalahBookingVip(valid)) {
      assert.equal(deskripsiBooking(valid), 'VIP:Dina @ R-02 [Matcha]');
    }
  });
});
