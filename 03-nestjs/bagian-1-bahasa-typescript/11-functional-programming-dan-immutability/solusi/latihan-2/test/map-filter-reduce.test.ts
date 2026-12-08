import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { totalTarifAktif, type BarisBooking } from '../src/map-filter-reduce.ts';

describe('latihan-2 map, filter, reduce pure', () => {
  it('menghitung total hanya untuk baris aktif di tenant cocok', () => {
    const data: readonly BarisBooking[] = [
      { tenant: 'melati', aktif: true, tarifSen: 150_000 },
      { tenant: 'melati', aktif: false, tarifSen: 900_000 },
      { tenant: 'melati', aktif: true, tarifSen: 100_000 },
    ];
    assert.equal(totalTarifAktif(data, 'melati'), 250_000);
  });
});
