// File: test/format-waktu-uang.test.ts
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  analisisTeksLayanan,
  cekSlotTerlambat,
  demoPresisiUang,
  formatDanKonversiZonaWaktu,
  parseKodeBooking,
} from '../src/format-waktu-uang.ts';

describe('format-waktu-uang Modul 06', () => {
  it('analisisTeksLayanan menjaga panjang grafem vs UTF-16 dan normalisasi NFC', () => {
    const res = analisisTeksLayanan('  senja ', 7);
    assert.equal(res.kodeInvoice, 'SLN-SEN-0007');
    assert.equal(res.nfcEqualNfd, false);
    assert.equal(res.panjangUtf16, 6);
    assert.equal(res.panjangGrafem, 5);
  });

  it('demoPresisiUang menghitung PPN bigint eksak dan membuktikan jebakan float', () => {
    const res = demoPresisiUang(125_000_050n);
    assert.equal(res.floatBiasaSama, false);
    assert.equal(res.ppnSenRoundHalfUp, 13_750_006n);
    assert.equal(res.totalTagihanSen, 138_750_056n);
  });

  it('formatDanKonversiZonaWaktu mengonversi Temporal UTC ke WIB, WITA, WIT', () => {
    const res = formatDanKonversiZonaWaktu('2026-08-17T03:30:00Z');
    assert.equal(res.dateBulanKetujuh, 8);
    assert.equal(res.temporalWib, '2026-08-17T10:30:00+07:00[Asia/Jakarta]');
    assert.equal(res.temporalWita, '2026-08-17T11:30:00+08:00[Asia/Makassar]');
    assert.equal(res.temporalWit, '2026-08-17T12:30:00+09:00[Asia/Jayapura]');
  });

  it('cekSlotTerlambat deterministik dengan clock terinjeksi', () => {
    const t = cekSlotTerlambat('2026-08-17', () => Temporal.Instant.from('2026-08-17T16:59:00Z'));
    assert.equal(t.hariIniWib, '2026-08-17');
    assert.equal(t.melewatiBatas, false);
  });

  it('parseKodeBooking memvalidasi format tanpa bug stateful regex /g', () => {
    const a = parseKodeBooking('BK-SNJ-202609-0015');
    const b = parseKodeBooking('BK-SNJ-202609-0015');
    assert.equal(a.valid, true);
    assert.equal(b.valid, true);
    assert.equal(a.tenant, 'SNJ');
    assert.equal(parseKodeBooking('SALAH').valid, false);
  });
});
