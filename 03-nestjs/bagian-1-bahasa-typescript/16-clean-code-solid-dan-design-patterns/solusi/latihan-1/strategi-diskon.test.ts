import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { strategiMember, strategiTamu, terapkanStrategiHarga } from './strategi-diskon.ts';

describe('Latihan 1 · OCP + Strategy TypeScript', () => {
  it('menerapkan strategi member vs tamu tanpa percabangan berulang', () => {
    assert.equal(terapkanStrategiHarga(200_000_00, strategiMember), 170_000_00);
    assert.equal(terapkanStrategiHarga(200_000_00, strategiTamu), 200_000_00);
  });
});
