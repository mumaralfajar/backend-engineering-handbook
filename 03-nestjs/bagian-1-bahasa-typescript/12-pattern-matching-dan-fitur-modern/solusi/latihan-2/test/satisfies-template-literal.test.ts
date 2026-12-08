import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { RUTE_TERDAFTAR } from '../src/satisfies-template-literal.ts';

describe('latihan-2 satisfies & template literal types', () => {
  it('mempertahankan tipe literal eksak sekaligus memenuhi RuteApi', () => {
    const r1: '/api/melati/booking' = RUTE_TERDAFTAR.bookingMelati;
    const r2: '/api/senja/tagihan' = RUTE_TERDAFTAR.tagihanSenja;
    assert.equal(r1, '/api/melati/booking');
    assert.equal(r2, '/api/senja/tagihan');
  });
});
