import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { buatPengali, terapkanDaftar } from './hof-pure-function.ts';

describe('latihan-1 HOF & pure function', () => {
  it('mengembalikan array baru tanpa memodifikasi sumber', () => {
    const asal = [10, 20, 30] as const;
    const hasil = terapkanDaftar(asal, buatPengali(3));
    assert.deepEqual(hasil, [30, 60, 90]);
    assert.deepEqual(asal, [10, 20, 30]);
  });
});
