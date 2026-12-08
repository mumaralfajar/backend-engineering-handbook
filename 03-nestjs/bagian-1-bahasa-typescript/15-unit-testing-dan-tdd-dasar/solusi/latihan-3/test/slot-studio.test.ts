import { describe, expect, it } from 'vitest';
import { hitungTarifSewaStudioSen } from '../src/slot-studio.ts';

describe('Latihan 3 · TDD hitungTarifSewaStudioSen', () => {
  it.each([
    { jam: 2, akhirPekan: false, harapanSen: 360_000_00 },
    { jam: 3, akhirPekan: true, harapanSen: 750_000_00 },
  ])('menghitung biaya $harapanSen sen untuk $jam jam', ({ jam, akhirPekan, harapanSen }) => {
    expect(hitungTarifSewaStudioSen(jam, akhirPekan)).toBe(harapanSen);
  });

  it('menolak durasi tidak valid', () => {
    expect(() => hitungTarifSewaStudioSen(0, false)).toThrow(RangeError);
    expect(() => hitungTarifSewaStudioSen(13, true)).toThrow(RangeError);
  });
});
