// File: packages/app/test/cli-workspace.test.ts
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { hitungGrandTotalSen } from '../src/cli-workspace.ts';

describe('@rekaan/app workspace + CJS interop', () => {
  it('menggabungkan @rekaan/domain ESM dan modul pajak CJS', () => {
    const hasil = hitungGrandTotalSen([
      { kode: 'SMR-SPA', merek: 'salon-melati-rekaan', tarifSen: 100_000_00 },
    ]);
    assert.deepEqual(hasil, {
      subtotalSen: 100_000_00,
      pajakSen: 11_000_00,
      grandTotalSen: 111_000_00,
    });
  });
});
