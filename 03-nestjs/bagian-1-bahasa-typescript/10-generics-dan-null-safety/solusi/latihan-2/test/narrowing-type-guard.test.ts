import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  adalahPaketStudio,
  ambilBiayaTambahan,
  formatStatusSlot,
} from '../src/narrowing-type-guard.ts';

describe('latihan-2 type guard, nullish coalescing & never', () => {
  it('menjaga nilai 0 yang sah dan menyaring payload unknown dengan is', () => {
    const nolBiaya: unknown = { jenis: 'STUDIO', namaStudio: 'Senja A', biayaTambahanSen: 0 };
    assert.equal(adalahPaketStudio(nolBiaya), true);
    if (adalahPaketStudio(nolBiaya)) {
      assert.equal(ambilBiayaTambahan(nolBiaya), 0);
    }
    const nullBiaya: PaketStudioShape = { jenis: 'STUDIO', namaStudio: 'Senja B', biayaTambahanSen: null };
    assert.equal(ambilBiayaTambahan(nullBiaya), 50_000);
    assert.equal(formatStatusSlot('TERSEDIA'), 'OK');
  });
});

type PaketStudioShape = {
  readonly jenis: 'STUDIO';
  readonly namaStudio: string;
  readonly biayaTambahanSen?: number | null;
};
