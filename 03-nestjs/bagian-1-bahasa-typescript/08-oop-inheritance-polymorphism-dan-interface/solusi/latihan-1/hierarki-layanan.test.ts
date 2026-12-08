import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { PaketPotong, type PaketDasar } from './hierarki-layanan.ts';

describe('latihan-1 hierarki-layanan', () => {
  it('extends, super, dan override menghitung tarif lewat tipe abstrak', () => {
    const p: PaketDasar = new PaketPotong('Potong+Masker', 45_000_00);
    assert.equal(p.nama, 'Potong+Masker');
    assert.equal(p.tarifSen(), 145_000_00);
  });
});
