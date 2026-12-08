import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { assertTeksTidakKosong, renderAksi } from './assertion-dan-union.ts';

describe('latihan-1 assertion function & exhaustive never', () => {
  it('menyempitkan unknown menjadi string dan melempar TypeError bila kosong', () => {
    const raw: unknown = 'Slot Siap';
    assertTeksTidakKosong(raw);
    assert.equal(raw.toUpperCase(), 'SLOT SIAP');
    assert.throws(() => assertTeksTidakKosong('   '), TypeError);
    assert.equal(renderAksi({ tipe: 'GAGAL', kode: 409 }), 'ERR_409');
  });
});
