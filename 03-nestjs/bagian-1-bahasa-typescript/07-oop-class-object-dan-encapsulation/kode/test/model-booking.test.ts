// File: test/model-booking.test.ts
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  AkunDepositLayanan,
  buatRingkasanTanpaClass,
} from '../src/model-booking.ts';

describe('model-booking Modul 07', () => {
  it('menjaga invarian saldo lewat #private field dan menolak overdraw', () => {
    const akun = new AkunDepositLayanan('A-1', 'salon-melati-rekaan', 50_000_00, 'Dasar');
    assert.equal(akun.cobaPotongTagihan(60_000_00), false);
    akun.topUp(25_000_00);
    assert.equal(akun.cobaPotongTagihan(60_000_00), true);
    assert.equal(akun.saldoSen, 15_000_00);
  });

  it('setter label menolak string kosong dan private TS tetap enumerable vs #private', () => {
    const akun = AkunDepositLayanan.buatStandar('B-2', 'studio-senja-rekaan');
    assert.throws(() => {
      akun.label = '   ';
    }, Error);
    const keys = Object.keys(akun);
    assert.equal(keys.includes('labelCompileTime'), true);
    assert.equal(keys.includes('#saldoSen'), false);
  });

  it('buatRingkasanTanpaClass menghasilkan DTO plain object yang bersih', () => {
    const dto = buatRingkasanTanpaClass('BK-01', 'salon-melati-rekaan', 200_000_00, 25_000_00);
    assert.deepEqual(dto, {
      kodeBooking: 'BK-01',
      tenant: 'salon-melati-rekaan',
      totalSen: 175_000_00,
    });
  });
});
