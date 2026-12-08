import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { rekapTenant } from '../src/laporan-paket-cli.ts';

describe('latihan-4 rekap CLI murni', () => {
  it('menghitung jumlah dan total atau null untuk tenant kosong', () => {
    assert.deepEqual(rekapTenant('melati'), { jumlah: 2, totalSen: 250_000 });
    assert.equal(rekapTenant('asing'), null);
  });
});
