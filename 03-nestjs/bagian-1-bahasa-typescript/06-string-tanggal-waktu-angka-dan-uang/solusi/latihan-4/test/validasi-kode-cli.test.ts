import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { validasiKode } from '../src/validasi-kode-cli.ts';

describe('latihan-4 validasi-kode-cli', () => {
  it('menerima kode booking sah dan menolak input buruk', () => {
    const ok = validasiKode('BK-MLT-202609-0012');
    assert.equal(ok.ok, true);
    assert.equal(ok.tenant, 'MLT');
    assert.equal(validasiKode('SALAH').ok, false);
  });
});
