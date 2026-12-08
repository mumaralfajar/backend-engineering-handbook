import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { DompetSalon } from '../src/enkapsulasi-saldo.ts';

describe('latihan-2 enkapsulasi-saldo', () => {
  it('#saldoSen tersembunyi dari Object.keys sedangkan private TS tetap muncul', () => {
    const d = new DompetSalon(100_000_00, 'VIP');
    assert.equal(Object.keys(d).includes('catatanCompileTime'), true);
    assert.equal(Object.keys(d).includes('#saldoSen'), false);
    assert.throws(() => {
      d.catatan = '  ';
    }, Error);
  });
});
