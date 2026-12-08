// File: test/koleksi-booking.test.ts
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  analisisSetLayanan,
  bandingkanBigOBooking,
  cekPrioritasBooking,
  hitungRingkasanStatus,
  tandaiPrioritasBooking,
  ujiJebakanObjectVsMap,
  urutkanTarifTanpaMutasi,
  type EntriBooking,
  type SlotLayananTuple,
} from '../src/koleksi-booking.ts';

describe('koleksi-booking Modul 05', () => {
  it('urutkanTarifTanpaMutasi tidak mengubah array asal dan mengurutkan numerik', () => {
    const asal = [350_000_00, 90_000_00, 120_000_00];
    const urut = urutkanTarifTanpaMutasi(asal);
    assert.deepEqual(asal, [350_000_00, 90_000_00, 120_000_00]);
    assert.deepEqual(urut, [90_000_00, 120_000_00, 350_000_00]);
  });

  it('ujiJebakanObjectVsMap membuktikan prototype trap pada {} dan keamanan Map', () => {
    const res = ujiJebakanObjectVsMap([['A', 1]], 'toString');
    assert.equal(res.objectLiteralKenaProto, true);
    assert.equal(res.mapAmanKetemu, false);
    assert.equal(res.mapUkuran, 1);
  });

  it('analisisSetLayanan mendeduplikasi dan menghitung irisan antar tenant', () => {
    const res = analisisSetLayanan(['A', 'B', 'A'], ['B', 'C']);
    assert.deepEqual(res.unikMelati, ['A', 'B']);
    assert.deepEqual(res.tersediaDiKeduanya, ['B']);
  });

  it('WeakMap dan Record status bekerja akurat', () => {
    const entri: EntriBooking = {
      id: 'BK-99',
      tenant: 'salon-melati-rekaan',
      kodeLayanan: 'POTONG-REKA',
      status: 'TERKONFIRMASI',
    };
    tandaiPrioritasBooking(entri, true);
    assert.equal(cekPrioritasBooking(entri), true);
    const rekap = hitungRingkasanStatus([entri]);
    assert.equal(rekap.TERKONFIRMASI, 1);
  });

  it('bandingkanBigOBooking jauh lebih hemat langkah dengan Map', () => {
    const katalog: SlotLayananTuple[] = Array.from({ length: 100 }, (_, i) => [
      `L-${i + 1}`,
      50_000_00,
      30,
    ]);
    const res = bandingkanBigOBooking(katalog, ['L-100', 'L-100']);
    assert.equal(res.langkahNestedLoop, 200);
    assert.equal(res.langkahMapIndex, 2);
    assert.equal(res.totalSen, 100_000_00);
  });
});
