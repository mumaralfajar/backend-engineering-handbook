import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { petakanKolom } from './generic-constraint-keyof.ts';

describe('latihan-1 generic constraint & keyof', () => {
  it('petakanKolom mengekstrak kolom sesuai kunci yang diizinkan compiler', () => {
    const data = [
      { kode: 'MLT-1', hargaSen: 100_000 },
      { kode: 'SNJ-2', hargaSen: 250_000 },
    ] as const;
    assert.deepEqual(petakanKolom(data, 'kode'), ['MLT-1', 'SNJ-2']);
    assert.deepEqual(petakanKolom(data, 'hargaSen'), [100_000, 250_000]);
  });
});
