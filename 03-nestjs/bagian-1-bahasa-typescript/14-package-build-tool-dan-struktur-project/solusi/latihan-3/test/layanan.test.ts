import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ringkasPaketStudio } from '../src/layanan.ts';

describe('Latihan 3 · struktur folder modular', () => {
  it('menghitung total paket studio secara modular', () => {
    const out = ringkasPaketStudio([
      { id: 'SSR-1', hargaSen: 150_000_00 },
      { id: 'SSR-2', hargaSen: 250_000_00 },
    ]);
    assert.equal(out, 'PAKET_MODULAR_OK | totalSen=40000000');
  });
});
