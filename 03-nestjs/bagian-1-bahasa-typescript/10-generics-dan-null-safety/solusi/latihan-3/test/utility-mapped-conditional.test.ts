import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  gabungProfilPublik,
  type EkstrakSukses,
  type PetaAktif,
  type PublikCabang,
} from '../src/utility-mapped-conditional.ts';

describe('latihan-3 utility, mapped & conditional types', () => {
  it('menerapkan Pick/Partial/Omit/Record/Mapped/Conditional types dengan ketat', () => {
    const awal: PublikCabang = { id: 'MLT', nama: 'Salon Melati', aktif: true };
    const hasil = gabungProfilPublik(awal, { aktif: false });
    assert.deepEqual(hasil, { id: 'MLT', nama: 'Salon Melati', aktif: false });

    const status: PetaAktif = { melati: true, senja: true };
    const nilai: EkstrakSukses<{ readonly ok: true; readonly data: string }> = 'OK';
    assert.equal(status.melati, true);
    assert.equal(nilai, 'OK');
  });
});
